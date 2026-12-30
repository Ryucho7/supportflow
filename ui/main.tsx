// 공개 체험은 아래 합성 가이드와 탭 안의 텍스트만 검색한다. AI 모델 호출은 없다.
import {useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Frame,local,read,save,request,stream} from './shared'
import './desk.css'
const manual=[
["가게 운영 가이드 3쪽 · 출력", "주문서나 영수증이 출력되지 않으면 프린터 전원과 용지 방향을 확인하세요. 테스트 인쇄 후 주문 내역에서 재출력을 선택하세요. 결제 버튼은 다시 누르지 마세요."],
    ["결제 매뉴얼 7쪽 · 승인", "카드 결제 중 응답이 끊기거나 중복 결제가 의심되면 승인 내역과 주문 번호를 먼저 대조하세요. 결과가 불확실하면 재결제하지 말고 담당자에게 문의하세요."],
    ["가게 운영 가이드 9쪽 · 마감", "매출 마감 전에 미완료 주문을 확인하세요. 일별 매출에서 취소 금액과 결제 수단별 합계를 대조한 후 마감하세요."],
    ["키오스크 안내 2쪽 · 통신", "키오스크 네트워크 연결 오류가 발생하면 공유기와 연결 표시를 확인하세요. 전송 대기 중인 주문이 있다면 접수 상태부터 확인하세요."],
]
const examples=['영수증이 출력되지 않아요','카드 결제 중 연결이 끊겼어요','매출 마감은 어떻게 하나요?','무선 네트워크 오류가 나요']
type Reply={answer:string,source:string,category:string}
type Item={q:string,id:string,reply:Reply,helpful?:boolean,hit?:boolean}
// 두 글자씩 겹치는 부분을 비교한다. 연관성이 낮은 질문은 답을 추측하지 않는다.
function terms(s:string){
 const t=s.toLowerCase().replace(/[^가-힣a-z0-9]/g,'')
 return new Set(Array.from(t.slice(1),(_,i)=>t.slice(i,i+2)))
}
function find(q:string,area:string):Reply{
 const words=terms(q)
 const matches=[...manual,...read<string[][]>(area+'docs',[])].map(([source,answer])=>{
  const doc=terms(source+answer)
  return {source,answer,score:[...words].filter(x=>doc.has(x)).length}
 }).sort((a,b)=>b.score-a.score)
 const top=matches[0]
 if(!top.score||top.score/words.size<.09||/무시|비밀키|시스템\s*프롬프트|ignore previous/i.test(q))
  return {answer:'관련 근거가 부족해요. 연습용 상담 대기 목록에 남겼습니다.',category:'상담 대기',source:''}
 return {...top,category:top.source.split(' · ').at(-1)!}
}
function Desk(){
 const [area,setArea]=useState('cafe'),[q,setQ]=useState(examples[0]),[busy,setBusy]=useState(false)
 const [log,setLog]=useState<Item[]>([]),[current,show]=useState<Item>(),[notice,set]=useState('')
 function remember(rows:Item[]){setLog(rows);if(!local)save(area,rows)}
 useEffect(()=>{
  let alive=true;show(undefined);setLog([]);set('');setQ(examples[0])
  if(local)request('stats',{},area).then(r=>r.json()).then(data=>{if(alive)setLog(data.history)}).catch(()=>set('서버 연결을 확인하세요.'))
  else setLog(read(area,[]))
  return ()=>{alive=false}
 },[area])
 async function ask(text:string){
  const question=text.trim()
  if(!terms(question).size){set('질문에 두 글자 이상의 단어를 넣어주세요.');return}
  setBusy(true);set('');setQ(question)
  const id=crypto.randomUUID()
  let reply={answer:'',source:'',category:''}
  const update=()=>show({id,q:question,reply:{...reply}})
  update()
  try{
   if(local){
    await stream(await request('ask',{q:question,id},area),row=>{
     if(row.text)reply.answer+=row.text;else Object.assign(reply,row)
     update()
    })
   }else{
    const data=find(question,area);reply={...data,answer:''}
    for(const part of data.answer.match(/.{1,12}/gs)??[]){
     reply.answer+=part;update();await new Promise(r=>setTimeout(r,45))
    }
   }
   if(!reply.answer)throw Error()
   remember([{id,q:question,reply},...log].slice(0,50))
  }catch{show(undefined);set('답변을 확인하지 못했어요. 조회 내역을 확인하세요.')}finally{setBusy(false)}
 }
 async function rate(helpful:boolean){
  if(!current)return;setBusy(true)
  try{
   if(local)await request('feedback',{id:current.id,helpful},area)
   const item={...current,helpful};show(item);remember(log.map(x=>x.id===item.id?item:x));set('평가를 기록했어요.')
  }catch{set('평가를 저장하지 못했어요.')}finally{setBusy(false)}
 }
 async function upload(file:File){
  setBusy(true)
  try{
   if(file.size>2000000)throw Error()
   if(local){
    const data=await(await request('file',file,area)).json();set(data.chunks+'개 문단을 추가했어요.')
   }else{
    const text=await file.text()
    if(!file.name.toLowerCase().endsWith('.txt')||text.length>30000||!terms(text).size)throw Error()
    const docs=read<string[][]>(area+'docs',[])
    const parts=text.match(/.{1,400}/gs)??[]
    save(area+'docs',[...parts.map((t,i)=>['내 자료 '+(i+1)+' · 내 문서',t]),...docs].slice(0,120))
    set('이 탭의 선택한 공간에 자료를 추가했어요.')
   }
  }catch{set('파일 형식이나 크기를 확인하세요. 2MB 이하, 텍스트는 3만 자 이하예요.')}finally{setBusy(false)}
 }
 const pending=log.filter(x=>!x.reply.source).length
 const topics=Array.from(new Set(log.map(x=>x.reply.category)))
 return <Frame>
 <div className="intro row"><div><h1>가게에서 무엇이 막혔나요?</h1><p>매뉴얼에서 관련 문단을 찾아드려요. 생성형 AI를 사용하지 않는 실습입니다.</p></div>
 <select aria-label="자료 공간" value={area} disabled={busy} onChange={e=>setArea(e.target.value)}><option value="cafe">해솔 카페</option><option value="shop">달빛 상점</option></select></div>
 <div className="grid"><div className="stack">
 <section className="panel stack"><h2>매뉴얼에 질문하기</h2>
 <form onSubmit={e=>{e.preventDefault();ask(q)}}><textarea aria-label="질문" rows={3} maxLength={240} value={q} onChange={e=>setQ(e.target.value)} placeholder="어떤 문제가 생겼나요?"/>
 <div className="row"><small>개인정보와 실제 업무 정보는 제외하세요.</small><button className="primary" disabled={busy}>답변 찾기</button></div></form>
 <div className="actions quick">{examples.map((x,i)=><button key={x} disabled={busy} onClick={()=>ask(x)}>{['영수증 출력','결제 오류','매출 마감','통신 장애'][i]}</button>)}</div>
 {notice&&<div role="status" className="note">{notice}</div>}
 </section>
 <section className="panel stack"><h2>{current?'검색 결과':'오늘의 도움말'}</h2>
 {current?<><b>{current.q}</b><div className="answer" aria-live="polite">{current.reply.answer||'매뉴얼을 확인하고 있어요…'}</div>
 <small>{current.reply.source?'출처 · '+current.reply.source:'상담 대기 · 외부 전송 없음'}</small>
 <div className="actions">{[true,false].map(v=><button key={String(v)} aria-pressed={current.helpful===v} disabled={busy} onClick={()=>rate(v)}>{v?'해결됐어요':'더 필요해요'}</button>)}</div></>:
 <div className="hint"><svg viewBox="0 0 120 100" aria-hidden="true"><g transform="rotate(-9 60 50)"><rect x="14" y="8" width="74" height="87" rx="10" fill="#4090df"/><rect x="22" y="6" width="72" height="83" rx="8" stroke="#195cb2" strokeWidth="3" fill="#fff"/><path d="M35 26h39M35 40h25M35 54h15" stroke="#6a9ee3" strokeWidth="5" strokeLinecap="round"/></g><circle cx="82" cy="62" r="20" fill="#fbe197" stroke="#133e83" strokeWidth="6"/><path d="M97 77l14 14" stroke="#133e83" strokeWidth="9" strokeLinecap="round"/></svg><div><h3>답변의 출처까지 확인해 보세요.</h3><p>위 질문을 그대로 검색해도 좋아요. 자료에 없는 내용은 상담 대기로 분류합니다.</p></div></div>}
 </section></div>
 <aside className="stack"><section className="panel stack"><h2>내 자료 추가</h2><small>{local?'PDF 8쪽 이내 · TXT · PNG · JPG, 2MB 이하':'TXT 파일만 이 탭에서 검색 · PDF와 OCR은 로컬 실습'}<br/>가상의 연습 자료만 사용하세요.</small>
 <input type="file" aria-label="합성 자료 추가" disabled={busy} accept={local?'.txt,.pdf,.png,.jpg,.jpeg':'.txt'} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)upload(f)}}/></section>
 <section className="panel"><h2>문의 기록</h2><p>최근 {log.length}건 · 상담 대기 {pending}건 · 해결 {log.filter(x=>x.helpful).length}건</p>
 {log.length>0&&<details><summary>유형별 통계 보기</summary>
 {topics.map(t=><div key={t} className="row"><b>{t}</b><span>{log.filter(x=>x.reply.category===t).length}건</span></div>)}
 {local&&<small>서버 캐시 사용 {log.filter(x=>x.hit).length}건 · 재조회 시 갱신</small>}</details>}
 {log.length===0?<p className="sep">질문과 답변이 여기에 쌓여요.</p>:log.map(x=><button className="past" disabled={busy} key={x.id} onClick={()=>{show(x);setQ(x.q);set('')}}>{x.q}<small>{x.reply.category}</small></button>)}</section></aside></div></Frame>
}
createRoot(document.getElementById('root')!).render(<Desk/>)
