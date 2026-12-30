"""내부 메모리와 합성 데이터로만 MCP 연결 및 이미지 OCR, PDF 추출을 확인한다."""
import asyncio,sys
from io import BytesIO
from PIL import Image,ImageDraw,ImageFont
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject,NameObject,DecodedStreamObject
from mcp import ClientSession,StdioServerParameters
from mcp.client.stdio import stdio_client
from retrieval import extract

async def check():
    # MCP 클라이언트가 표준 입출력으로 찾은 도구를 한 번만 호출한다.
    server=StdioServerParameters(command=sys.executable,args=["manual_tool.py"])
    async with stdio_client(server) as (read,write):
        async with ClientSession(read,write) as session:
            await session.initialize()
            assert (await session.list_tools()).tools[0].name=="lookup"
            answer=await session.call_tool("lookup",{"question":"영수증 출력"})
            assert not answer.isError and "프린터" in answer.content[0].text
    image=Image.new("RGB",(540,150),"white")
    ImageDraw.Draw(image).text((25,30),"MANUAL TEST",font=ImageFont.load_default(size=63),fill="black")
    data=BytesIO()
    image.save(data,"PNG")
    assert "MANUAL" in extract(data.getvalue())[0][1].upper()
    pdf=PdfWriter()
    page=pdf.add_blank_page(width=320,height=150)
    font=DictionaryObject({NameObject("/Type"):NameObject("/Font"),NameObject("/Subtype"):NameObject("/Type1"),
                           NameObject("/BaseFont"):NameObject("/Helvetica")})
    page[NameObject("/Resources")]=DictionaryObject({NameObject("/Font"):DictionaryObject({NameObject("/F1"):font})})
    stream=DecodedStreamObject()
    stream.set_data(b"BT /F1 18 Tf 20 80 Td (SUPPORT GUIDE) Tj ET")
    page[NameObject("/Contents")]=stream
    data=BytesIO()
    pdf.write(data)
    assert "SUPPORT GUIDE" in extract(data.getvalue())[0][1]
    print("MCP, OCR, PDF OK")
if __name__=="__main__":asyncio.run(check())
