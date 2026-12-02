"""Decode codes produced by @sealed/qr with OpenCV (standard, Aruco and WeChat decoders).
Usage: node --experimental-strip-types scripts/qr-cases.ts > /tmp/cases.json && python3 scripts/verify-qr.py /tmp/cases.json
Needs: pip install opencv-contrib-python numpy"""
import json, sys
import numpy as np, cv2
cases = json.load(open(sys.argv[1]))
decoders = [cv2.QRCodeDetectorAruco(), cv2.QRCodeDetector()]
wechat = cv2.wechat_qrcode_WeChatQRCode() if hasattr(cv2, 'wechat_qrcode_WeChatQRCode') else None
fails = []
for c in cases:
    m = np.array([[int(ch) for ch in r] for r in c['m']], dtype=np.uint8)
    img = np.pad(np.where(m == 1, 0, 255).astype(np.uint8), 4, constant_values=255)
    ok = False
    for s in (8, 5, 12):
        big = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_NEAREST)
        if wechat is not None:
            res, _ = wechat.detectAndDecode(big)
            ok = bool(res) and res[0] == c['t']
        for d in decoders:
            if ok: break
            ok = d.detectAndDecode(big)[0] == c['t']
        if ok: break
    if not ok: fails.append(f"{c['ecl']}{c['v']}")
print(f"{len(cases) - len(fails)}/{len(cases)} decoded", "failures: " + ", ".join(fails) if fails else "")
sys.exit(1 if fails else 0)
