from parse_archives import *
import base64
url=json.loads(Path('review/old-soc-18-2.json').read_text())['url']
with pymupdf.open(stream=urllib.request.urlopen(url).read(),filetype='pdf') as doc:
 pix=doc[2].get_pixmap(matrix=pymupdf.Matrix(3,3),clip=(90,470,520,632))
 Path('review/map.json').write_text(json.dumps(base64.b64encode(pix.tobytes()).decode()))
