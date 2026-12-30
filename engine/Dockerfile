# OCR은 네트워크 API를 호출하지 않고 컨테이너 안에서 처리한다.
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-kor && rm -rf /var/lib/apt/lists/*
WORKDIR /svc
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py ./
USER 10001
CMD ["uvicorn","service:app","--host","0.0.0.0","--port","8000","--no-access-log"]
