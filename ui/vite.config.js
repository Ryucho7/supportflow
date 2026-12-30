// 개발 서버에서만 같은 출처의 요청을 전용 Spring 서버에 전달한다.
export default {server:{proxy:{'/api':'http://127.0.0.1:18410','/oauth2':'http://127.0.0.1:18410','/login':'http://127.0.0.1:18410'}}}
