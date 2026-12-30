"""Claude 등 외부 모델 없이도 로컬 MCP 클라이언트에서 확인하는 읽기 전용 도구."""
from mcp.server.fastmcp import FastMCP
from retrieval import MANUAL, ranked

mcp=FastMCP("supportflow")
@mcp.tool()
def lookup(question:str)->dict:
    """공개 합성 매뉴얼에서만 검색한다. 업로드 자료에는 접근하지 않는다."""
    return ranked(question[:240],[(a,b,0) for a,b in MANUAL]) or {"category":"상담 연결"}
if __name__=="__main__":
    mcp.run(transport="stdio")
