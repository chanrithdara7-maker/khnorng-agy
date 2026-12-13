"""Deterministic lossless image export from the bundled Three.js film."""

from pathlib import Path
import time, argparse, threading, struct
from http.server import HTTPServer, BaseHTTPRequestHandler
from playwright.sync_api import sync_playwright
from preview import create

parser = argparse.ArgumentParser()
parser.add_argument("--width", type=int, default=1920)
parser.add_argument("--fps", type=int, default=60)
parser.add_argument("--q", type=int, default=1)
parser.add_argument("--start", type=int, default=0)
parser.add_argument("--end", type=int, default=None)
parser.add_argument("--directory", default="render/frames")
parser.add_argument("--incremental", action="store_true")
parser.add_argument("--step", type=int, default=1)
cfg = parser.parse_args()
N = cfg.fps * 30
directory = Path(cfg.directory)
directory.mkdir(exist_ok=True, parents=True)


def name(i):
    return directory / f"{i:05d}.png"


class Sink(BaseHTTPRequestHandler):
    def headers_cors(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST,OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "content-type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()

    def do_OPTIONS(self):
        self.headers_cors()

    def do_POST(self):
        i = int(self.path[1:])
        assert 0 <= i < N
        size = int(self.headers["content-length"])
        assert 8000 < size < cfg.width**2 * 4
        data = self.rfile.read(size)
        assert data[:8] == b"\x89PNG\r\n\x1a\n" and data[-8:-4] == b"IEND"
        assert struct.unpack(">II", data[16:24]) == (cfg.width, cfg.width * 9 // 16)
        tmp = name(i).with_suffix(".tmp")
        tmp.write_bytes(data)
        tmp.rename(name(i))
        self.headers_cors()

    def log_message(self, *args):
        pass


server = HTTPServer(("127.0.0.1", 0), Sink)
threading.Thread(target=server.serve_forever, daemon=True).start()
entry = "http://127.0.0.1:%d/" % server.server_address[1]
js = """async ([i,t,addr])=>{
 draw(t);
 const canvas=document.querySelector('canvas');
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw Error('No PNG');
 const r=await fetch(addr+i,{method:'POST',body:blob});
 if(!r.ok)throw Error(r.status);
 return blob.size;
}"""


def frames():
    indexes = list(range(cfg.start, cfg.end or N, cfg.step))
    if cfg.incremental:
        indexes.sort(
            key=lambda n: (
                0 if n % 20 == 0 else 1 if n % 4 == 0 else 2 if n % 2 == 0 else 3
            )
        )
    return [n for n in indexes if not name(n).exists()]


pending = frames()
print(len(pending), "frames queued", flush=True)
t0 = time.time()
if pending:
    with sync_playwright() as pw:
        b, page = create(pw, cfg.width, cfg.q)
        print("loaded", round(time.time() - t0, 1), "s", flush=True)
        for k, i in enumerate(pending):
            st = time.time()
            n = page.evaluate(js, [i, i / cfg.fps, entry])
            assert name(i).is_file()
            if k < 8 or k % 10 == 9 or k == len(pending) - 1:
                eta = (time.time() - t0) * (len(pending) - 1 - k) / (k + 1)
                print(
                    time.strftime("%H:%M:%S"),
                    k + 1,
                    "/",
                    len(pending),
                    "index",
                    i,
                    n,
                    "bytes",
                    round(time.time() - st, 3),
                    "s",
                    round(eta / 60, 1),
                    "min left",
                    flush=True,
                )
        b.close()
server.shutdown()
