"""전용 네트워크의 검색 서비스. 사용자 문서는 데이터로만 처리하며 명령을 실행하지 않는다."""
from pathlib import Path as SecretPath
import os, time, json, uuid, hashlib, asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from pymongo import MongoClient
import boto3, psycopg, redis
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from retrieval import MANUAL, vector, ranked, extract, pieces


def local_secret(name):
    """Compose에서는 전용 파일을 읽고 기존 단독 실행만 환경 변수를 사용한다."""
    path=SecretPath('/run/secrets') / name
    return path.read_text(encoding='utf-8') if path.is_file() else os.environ[name]


events=MongoClient("mongodb://mongo:27017",serverSelectionTimeoutMS=4000).support.events
cache=redis.Redis(host="redis",socket_timeout=3)
# 개발용 S3 대역의 내부 주소만 지정한다. 실제 클라우드 자격 증명을 읽지 않는다.
files=boto3.client("s3",endpoint_url="http://files:5000",region_name="us-east-1",
    aws_access_key_id="local",aws_secret_access_key="local")
provider=TracerProvider()
spans=InMemorySpanExporter()
provider.add_span_processor(SimpleSpanProcessor(spans))
tracer=provider.get_tracer("supportflow")
def db():
    return psycopg.connect(host="db",user="lab",dbname="lab",password=local_secret("LAB_SECRET"))
def add(conn,space,title,body):
    conn.execute("insert into docs values(%s,%s,%s,%s::vector) on conflict do nothing",
        (space,title,body,json.dumps(vector(title+" "+body))))
@asynccontextmanager
async def startup(_):
    for attempt in range(30):
        try:
            files.create_bucket(Bucket="manuals")
            cache.ping()
            events.create_index([("space",1),("id",1)],unique=True)
            with db() as conn:
                conn.execute("create extension if not exists vector")
                conn.execute("""create table if not exists docs(space text,title text,body text,
                    features vector(384),primary key(space,title))""")
                for a,b in MANUAL:add(conn,"public",a,b)
            break
        except Exception:
            if attempt==29:raise
            await asyncio.sleep(2)
    yield
app=FastAPI(lifespan=startup)
class Question(BaseModel):
    q:str=Field(min_length=2,max_length=240)
    id:uuid.UUID
class Rating(BaseModel):
    id:uuid.UUID
    helpful:bool
def tenant(request):
    return str(uuid.UUID(request.headers["x-space"]))

@app.post("/file")
async def upload(request:Request):
    space=tenant(request)
    data=await request.body()
    try:parts=await asyncio.to_thread(extract,data)
    except Exception:raise HTTPException(400)
    doc=hashlib.sha256(data).hexdigest()
    files.put_object(Bucket="manuals",Key=space+"/"+doc,Body=data)
    with db() as conn:
        for i,(page,part) in enumerate(parts):
            add(conn,space,f"자료 {doc[:8]} {page}쪽 {i+1} · 내 문서",part)
    cache.incr(space+":version")
    return {"chunks":len(parts)}

def answer(space,q):
    # 문서가 바뀌면 버전도 바뀌어 이전 답을 사용하지 않는다.
    version=cache.get(space+":version") or b"0"
    key=space+":"+version.decode()+":"+hashlib.sha256(q.encode()).hexdigest()
    result=cache.get(key)
    if result:return json.loads(result),True
    with tracer.start_as_current_span("document.search"):
        with db() as conn:
            rows=conn.execute("""select title,body,1-(features <=> %s::vector) sim
                from docs where space in ('public',%s) order by sim desc limit 16""",
                (json.dumps(vector(q)),space)).fetchall()
        match=ranked(q,rows)
    # 외부 수집기로 전송하지 않는다. 실습 메모리를 주기적으로 비운다.
    if len(spans.get_finished_spans())>=256:spans.clear()
    reply=match or {"source":"","answer":"근거를 찾지 못했어요. 상담 대기 목록에 남겼습니다.",
                    "category":"상담 대기"}
    cache.setex(key,240,json.dumps(reply))
    return reply,False

@app.post("/ask")
def ask(request:Request,item:Question):
    if not pieces(item.q):raise HTTPException(400)
    space=tenant(request)
    identity={"space":space,"id":str(item.id)}
    old=events.find_one(identity)
    if old is None:
        start=time.monotonic()
        reply,hit=answer(space,item.q)
        events.update_one(identity,{"$setOnInsert":dict(q=item.q,reply=reply,hit=hit,
            ms=round((time.monotonic()-start)*1000),at=time.time())},upsert=True)
        old=events.find_one(identity)
    if old["q"]!=item.q:raise HTTPException(409)
    async def stream():
        # 1차 근거를 먼저 보내고 발췌문을 짧은 단위로 나눠 전달한다.
        payload=old["reply"]
        yield "data: "+json.dumps({"source":payload["source"],"category":payload["category"]})+"\n\n"
        body=payload["answer"]
        for i in range(0,len(body),14):
            yield "data: "+json.dumps({"text":body[i:i+14]})+"\n\n"
            await asyncio.sleep(.045)
    return StreamingResponse(stream(),media_type="text/event-stream")

@app.post("/feedback")
def feedback(request:Request,item:Rating):
    row=events.update_one({"space":tenant(request),"id":str(item.id)},{"$set":{"helpful":item.helpful}})
    if not row.matched_count:raise HTTPException(404)
    return {"ok":True}

@app.post("/stats")
def stats(request:Request):
    space=tenant(request)
    history=list(events.find({"space":space},{"_id":0,"space":0}).sort("at",-1).limit(50))
    return {"history":history}
