package io.github.ryucho7.supportflow;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;
import java.util.UUID;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;

/** SupportFlow 전용 서버. 개인 실습용 익명 공간을 다른 서비스와 공유하지 않는다. */
@SpringBootApplication
@EnableScheduling
public class App {
    public static void main(String[] args) { SpringApplication.run(App.class,args); }
    /** 탭에서 생성한 임의 키를 검사한다. 실명 인증 용도로 사용하지 않는다. */
    static String visit(String key) {
        if(key==null || !key.matches("[a-f0-9]{64}")) throw new ResponseStatusException(FORBIDDEN);
        return key;
    }
    /** 생성 요청에 최초 발급한 번호를 재사용해야 같은 작업으로 식별할 수 있다. */
    static UUID check(UUID id) {
        if(id==null || id.version()!=4 || id.variant()!=2) throw new ResponseStatusException(BAD_REQUEST);
        return id;
    }
}
