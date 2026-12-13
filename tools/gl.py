from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=gl','--ignore-gpu-blocklist','--ozone-platform=x11','--disable-dev-shm-usage'])
 page=b.new_page()
 print(page.evaluate("""()=>{let gl=document.createElement('canvas').getContext('webgl2');return gl&&[gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),gl.getParameter(gl.MAX_TEXTURE_SIZE)]}"""))
 b.close()
