package io.github.ryucho7.supportflow;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

/** 익명 공간과 업무 규칙을 빠르게 검사한다. 외부 연동은 tests/check.py가 검증한다. */
class RulesTest {
    @Test void invalidOwnerAndId(){
        assertThrows(ResponseStatusException.class,()->App.visit("bad"));
        assertThrows(ResponseStatusException.class,()->App.check(new UUID(0,0)));
    }
    @Test void isolateDocuments(){
        String key="a".repeat(64);
        assertNotEquals(Desk.scope(key,"cafe",null),Desk.scope(key,"shop",null));
        assertNotEquals(Desk.scope(key,"cafe",()->"user"),Desk.scope(key,"cafe",null));
        assertThrows(ResponseStatusException.class,()->Desk.scope(key,"all",null));
    }
}
