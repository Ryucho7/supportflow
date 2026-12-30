# 서버는 권한이 제한된 계정으로 실행한다.
FROM eclipse-temurin:21-jre-alpine
COPY build/libs/app.jar /app.jar
USER 10001
ENTRYPOINT ["java","-Xmx320m","-XX:ActiveProcessorCount=2","-jar","/app.jar"]
