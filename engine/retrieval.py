"""모델 없이 글자 조각의 유사도와 키워드로 출처를 찾는다."""
import math, re, hashlib

MANUAL = [
    ("가게 운영 가이드 3쪽 · 출력", "주문서나 영수증이 출력되지 않으면 프린터 전원과 용지 방향을 확인하세요. 테스트 인쇄 후 주문 내역에서 재출력을 선택하세요. 결제 버튼은 다시 누르지 마세요."),
    ("결제 매뉴얼 7쪽 · 승인", "카드 결제 중 응답이 끊기거나 중복 결제가 의심되면 승인 내역과 주문 번호를 먼저 대조하세요. 결과가 불확실하면 재결제하지 말고 담당자에게 문의하세요."),
    ("가게 운영 가이드 9쪽 · 마감", "매출 마감 전에 미완료 주문을 확인하세요. 일별 매출에서 취소 금액과 결제 수단별 합계를 대조한 후 마감하세요."),
    ("키오스크 안내 2쪽 · 통신", "키오스크 네트워크 연결 오류가 발생하면 공유기와 연결 표시를 확인하세요. 전송 대기 중인 주문이 있다면 접수 상태부터 확인하세요."),
]
def pieces(text):
    raw=re.sub(r"[^가-힣a-z0-9]","",text.lower())
    return {raw[i:i+2] for i in range(len(raw)-1)}

def vector(text):
    # Python 내장 hash는 재기동 시 달라지므로 고정된 해시를 쓴다.
    v=[0]*384
    for term in pieces(text):
        v[int.from_bytes(hashlib.sha256(term.encode()).digest()[:4],"big")%384]+=1
    return v

def ranked(query,rows):
    """질문과 무관한 답을 만들지 않고 최소한의 문자 일치가 있어야 발췌한다."""
    terms=pieces(query)
    if len(terms)<1 or re.search(r"무시|시스템\s*프롬프트|ignore previous|비밀키",query,re.I):
        return None
    scored=[]
    for title,text,sim in rows:
        common=len(terms & pieces(title+" "+text))
        if common and common/len(terms)>=0.09:
            scored.append((common+float(sim),title,text))
    if not scored:return None
    _,title,body=max(scored)
    return {"source":title,"answer":body,"category":title.split(" · ")[-1]}

def extract(data):
    """합성 PDF, PNG/JPEG, UTF-8 텍스트만 받는다. 스캔 이미지 OCR은 제한 시간 안에 실행한다."""
    from io import BytesIO
    if not data or len(data)>2000000:raise ValueError()
    if data.startswith(b"%PDF-"):
        from pypdf import PdfReader
        pdf=PdfReader(BytesIO(data))
        if pdf.is_encrypted or len(pdf.pages)>8:raise ValueError()
        pages=[p.extract_text() or "" for p in pdf.pages]
    elif data.startswith((b"\x89PNG",b"\xff\xd8")):
        import subprocess
        from PIL import Image
        with Image.open(BytesIO(data)) as im:
            if im.width*im.height>5000000:raise ValueError()
            im.verify()
        job=subprocess.run(["tesseract","stdin","stdout","-l","kor+eng"],input=data,capture_output=True,check=True,timeout=12)
        pages=[job.stdout.decode()]
    else:
        pages=[data.decode("utf8")]
    if sum(map(len,pages))>30000:raise ValueError()
    chunks=[]
    for no,page in enumerate(pages,1):
        text=" ".join(page.split())
        for n in range(0,len(text),340):
            part=text[n:n+400]
            if pieces(part):chunks.append((no,part))
    if not chunks:raise ValueError()
    return chunks
