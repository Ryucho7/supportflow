# SupportFlow

**질문이 들어오면 어디서 근거를 찾을까요?**

[체험판](https://ryucho7.github.io/supportflow/) · [25단계 학습 가이드](https://ryucho7.github.io/supportflow/guide.html) · [포트폴리오](https://ryucho7.github.io/#more)

공개판은 탭 안의 TXT와 가상 매뉴얼만 사용합니다. 로컬은 PDF·이미지 추출, pgvector와 Redis, MongoDB, S3 대역을 사용합니다. 두 모드 모두 LLM을 호출하지 않습니다.

## 실행과 검증

Java 21, Docker Desktop의 Linux 컨테이너, Node.js 24, Python 3.12를 사용했습니다. 저장소 루트에서 PowerShell로 실행합니다.

```powershell
# 처음 시작할 때 한 번만 설정합니다. 실행 중에는 같은 셸과 값을 유지하세요.
$env:LAB_SECRET = [guid]::NewGuid().ToString("N")
.\gradlew.bat test bootJar
docker compose up -d --build
docker compose logs --tail 12 app
# 서버 기동을 확인한 뒤 합성 요청을 검증합니다.
python tests/check.py
Set-Location ui
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

http://localhost:5210 에서 로컬 연결 모드를 확인하세요. 전용 API 주소는 127.0.0.1:18410 입니다. 공개판은 이 주소를 호출하지 않습니다. 별도 탭에서 같은 체험을 시작하면 독립된 공간이 생깁니다. 로컬 API는 실습 전용이며 공용망에 열지 마세요.

종료하려면 Vite를 Ctrl+C로 멈추고 저장소 루트로 돌아와 같은 셸에서 **docker compose stop**을 실행하세요. DB는 임시 저장소라 컨테이너를 중지하면 거래와 문서 색인 등 실습 기록이 사라질 수 있습니다.

## 문서 처리

기본 상태에서 LLM, 유료 임베딩 API, 외부 S3 요청은 없습니다. 글자 조각 기반 특징 벡터와 문자열 일치 점수를 사용합니다. 답은 원문 발췌 또는 실습용 상담 대기입니다. 학습된 모델을 이용한 의미 검색과 생성은 제외했습니다.

- 공개판 TXT는 탭의 세션 저장소에만 저장합니다. 로컬은 Moto S3, PostgreSQL, MongoDB와 Redis에 연습 자료를 저장합니다. PDF 8쪽 이내 또는 별도 PNG/JPEG를 지원합니다. 신뢰할 수 있는 합성 자료만 넣으세요.
- 엔진 기동 뒤 `docker compose exec engine python check_tools.py`로 MCP 표준 입출력 호출, 합성 영문 이미지 OCR과 PDF 추출을 검사합니다. 한글 OCR 정확도와 일반 고객 상담의 적중률은 측정하지 않았습니다.
- 두 연습 공간은 자료 격리를 보여줍니다. 기본 익명 키는 직원 권한 관리 수단이 아닙니다. 선택 프로필 oauth는 GitHub OAuth 클라이언트 등록과 두 환경 변수 주입이 필요합니다. 콜백은 http://localhost:5210/login/oauth2/code/github 입니다. 앱 컨테이너의 SPRING_PROFILES_ACTIVE, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET을 외부에서 주입하면 /oauth2/authorization/github 에서 시작할 수 있습니다. 실제 소셜 로그인은 검증하지 않았습니다.
- OpenTelemetry 검색 구간은 메모리에서 수집합니다. 영구 추적 서버 연동은 제외했습니다. Spring 관리 지표는 컨테이너 내부 9080 포트에 있습니다.
- infra는 기본 비활성인 S3 예시로 Terraform 형식과 유효성만 확인했습니다. AWS에 적용하지 않습니다.

## 소스 읽는 순서

먼저 [실습 가이드](docs/실습_가이드.html)를 브라우저에서 열고 [화면](ui/main.tsx), [요청과 응답](ui/shared.tsx), [서버](src/main/java/io/github/ryucho7/supportflow), [통합 검증](tests/check.py) 순으로 살펴보세요. 각 단계의 파일명은 설명 시점의 커밋과 줄 번호에 연결됩니다. GitHub Actions는 Java 테스트와 프런트엔드 빌드가 성공하면 GitHub Pages에 정적 파일만 배포합니다.
