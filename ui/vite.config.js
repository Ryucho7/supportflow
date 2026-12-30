// 로컬 개발 서버와 배포 빌드 모두 같은 한글 실습 가이드를 사용한다.
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const guide=fileURLToPath(new URL('../docs/실습_가이드.html',import.meta.url))
const endpoint='http://127.0.0.1:18410'
export default {
  server:{proxy:{'/api':endpoint,'/oauth2':endpoint,'/login':endpoint}},
  plugins:[{
    name:'study-guide',
    configureServer(server){
      // 허용된 문서 한 개만 읽는다. URL을 로컬 파일 경로로 변환하지 않는다.
      server.middlewares.use((req,res,next)=>{
        if(req.url?.split('?')[0]!=='/guide.html')return next()
        res.setHeader('Content-Type','text/html; charset=utf-8')
        res.end(readFileSync(guide))
      })
    },
    generateBundle(){
      this.emitFile({type:'asset',fileName:'guide.html',source:readFileSync(guide)})
    }
  }]
}
