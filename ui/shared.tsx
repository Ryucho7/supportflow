// 공개 체험은 이 탭의 합성 데이터만 쓴다. 로컬 모드에서만 개발 서버와 통신한다.
import React from 'react'
import './lab.css'
export const local=location.hostname==='localhost'&&location.port==='5210'
export const prefix='supportflow.v1.'
export const read=<T,>(key:string,fallback:T):T=>{
 try{return JSON.parse(sessionStorage.getItem(prefix+key)??'null')??fallback}catch{return fallback}
}
export function save(key:string,value:unknown){sessionStorage.setItem(prefix+key,JSON.stringify(value))}
function visit(){
 let k=read('visit','')
 if(!k){k=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');save('visit',k)}
 return k
}
// 네트워크 실패는 처리 결과 미확정으로 다룬다. 이 함수에서 쓰기를 재시도하지 않는다.
export async function request(path:string,body?:unknown,area='cafe',signal?:AbortSignal){
 if(!local)throw Error('로컬 실습 서버에서 사용할 수 있습니다.')
 const res=await fetch('/api/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':body instanceof File?'application/octet-stream':'application/json','X-Visit':visit(),'X-Area':area},redirect:'error',cache:'no-store',
 body:body instanceof File?body:JSON.stringify(body),signal:signal??AbortSignal.timeout(35000)})
 if(!res.ok)throw Error(res.status===409?'이미 처리했거나 현재 상태에서 할 수 없는 작업입니다.':res.status===400?'입력 내용을 확인하세요.':'서버 상태를 다시 확인하세요.')
 return res
}
// 네트워크 조각이 중간에 끊겨도 줄 단위로 완성한 JSON만 읽는다.
export async function stream(res:Response,consume:(row:any)=>void){
 const reader=res.body!.pipeThrough(new TextDecoderStream()).getReader()
 let pending=''
 while(true){
  const {done,value}=await reader.read();if(done)break
  const parts=(pending+value).split('\n');pending=parts.pop()!
  for(const line of parts)if(line.startsWith('data:'))consume(JSON.parse(line.slice(5)))
 }
}
export function Frame({children}:{children:React.ReactNode}){
 return <><header><div className="wrap bar"><a className="logo" href="./"><svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="12" fill="currentColor"/><path d="M11 11h18v14H19l-6 5v-5h-2z M16 17h8" stroke="white" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></svg>SupportFlow</a><nav><a href="https://ryucho7.github.io/#more">포트폴리오</a><a href="./guide.html">실습 가이드</a></nav></div></header>
 <main className="wrap">{children}</main>
 <footer className="wrap bar"><span>{local?'내 PC · 전용 서버 연결 모드':'브라우저 체험 · 이 탭에만 저장'} · 합성 데이터</span><a href="https://github.com/Ryucho7/supportflow">GitHub 소스 ↗</a></footer></>
}
