package io.github.ryucho7.supportflow;

import java.net.*;
import java.net.http.*;
import java.net.http.HttpRequest;
import java.time.Duration;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.security.Principal;
import org.springframework.context.annotation.Bean;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.*;
import static org.springframework.http.HttpStatus.*;

/** 개인 실습용 Gateway. 브라우저는 Python 서비스 주소나 DB에 직접 접근할 수 없다. */
@RestController
@RequestMapping("/api")
public class Desk {
    private final HttpClient client=HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
        .connectTimeout(Duration.ofSeconds(4)).build();
    /** OAuth 등록 정보가 주입된 실행 환경에서만 로그인을 활성화한다. */
    @Bean static SecurityFilterChain policy(HttpSecurity http,ObjectProvider<ClientRegistrationRepository> clients) throws Exception{
        boolean login=clients.getIfAvailable()!=null;
        // 쓰기 API는 모든 요청에서 임의의 전용 헤더 두 개를 요구하며 교차 출처를 허용하지 않는다.
        http.csrf(c->c.ignoringRequestMatchers("/api/**"))
            .authorizeHttpRequests(a->{
                if(login)a.requestMatchers("/api/**").authenticated();
                a.anyRequest().permitAll();
            });
        if(login)http.oauth2Login(c->c.defaultSuccessUrl("http://localhost:5210/",true));
        return http.build();
    }
    /** 로그인 주체와 방문 키, 선택한 연습 공간을 합쳐 자료의 검색 범위를 고정한다. */
    static String scope(String visit,String area,Principal p){
        if(!Set.of("cafe","shop").contains(area))throw new ResponseStatusException(BAD_REQUEST);
        return UUID.nameUUIDFromBytes(((p==null?"anonymous":p.getName())+":"+App.visit(visit)+":"+area)
            .getBytes(StandardCharsets.UTF_8)).toString();
    }
    @PostMapping("/{action}")
    public ResponseEntity<StreamingResponseBody> forward(@PathVariable String action,
            @RequestHeader("X-Visit") String key,@RequestHeader("X-Area") String area,
            @RequestBody byte[] payload,Principal principal) throws Exception {
        if(!Set.of("ask","stats","file","feedback").contains(action))throw new ResponseStatusException(NOT_FOUND);
        if(payload.length>2000000)throw new ResponseStatusException(PAYLOAD_TOO_LARGE);
        var req=HttpRequest.newBuilder(URI.create("http://engine:8000/"+action))
            .timeout(Duration.ofSeconds(30)).header("X-Space",scope(key,area,principal))
            .header("Content-Type",action.equals("file")?"application/octet-stream":"application/json")
            .POST(HttpRequest.BodyPublishers.ofByteArray(payload)).build();
        var response=client.send(req,HttpResponse.BodyHandlers.ofInputStream());
        if(response.statusCode()!=200){
            response.body().close();
            throw new ResponseStatusException(response.statusCode()<500?BAD_REQUEST:BAD_GATEWAY);
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .contentType(action.equals("ask")?MediaType.TEXT_EVENT_STREAM:MediaType.APPLICATION_JSON)
            .body(out->{try(var stream=response.body()){
                byte[] buffer=new byte[4096];int n;
                while((n=stream.read(buffer))!=-1){out.write(buffer,0,n);out.flush();}
            }});
    }
}
