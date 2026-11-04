import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

// pdf.js runs inside a hidden WebView; it rebuilds text lines from glyph positions
// and posts them back. Needs internet the first time to load pdf.js.
// pdf.js 4.x (patched for CVE-2024-4367) is ES-module only; eval stays off as a second guard (M21)
export const PDF_HTML = `<!doctype html><html><head><meta charset="utf-8">
</head><body><script type="module">
import * as pdfjsLib from 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';
function send(o) { window.ReactNativeWebView.postMessage(JSON.stringify(o)); }
window.readPdf = async function (b64, password) {
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const pdf = await pdfjsLib.getDocument({ data: bytes, password: password || undefined, isEvalSupported: false }).promise;
    const out = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const content = await (await pdf.getPage(p)).getTextContent();
      const rows = [];
      content.items.forEach(function (it) {
        if (!it.str.trim()) return;
        const y = it.transform[5], x = it.transform[4];
        let row = rows.find(function (r) { return Math.abs(r.y - y) < 3; });
        if (!row) { row = { y: y, items: [] }; rows.push(row); }
        row.items.push({ x: x, s: it.str });
      });
      rows.sort(function (a, b) { return b.y - a.y; });
      rows.forEach(function (r) {
        r.items.sort(function (a, b) { return a.x - b.x; });
        out.push(r.items.map(function (i) { return i.s; }).join('  '));
      });
    }
    send({ type: 'text', text: out.join('\\n') });
  } catch (e) {
    if (e && e.name === 'PasswordException') send({ type: 'password', wrong: e.code === 2 });
    else send({ type: 'error', message: String(e && e.message || e) });
  }
};
send({ type: 'ready' });
</script></body></html>`;

/**
 * <PdfTextReader ref={r} onText={...} onPassword={(wrong) => ...} onError={...} />
 * then r.current.read(base64, password?) once onReady has fired.
 */
const PdfTextReader = forwardRef(function PdfTextReader({ onReady, onText, onPassword, onError }, ref) {
  const web = useRef(null);

  useImperativeHandle(ref, () => ({
    read(base64, password) {
      web.current?.injectJavaScript(`window.readPdf(${JSON.stringify(base64)}, ${JSON.stringify(password || '')}); true;`);
    },
  }));

  const onMessage = (e) => {
    const msg = JSON.parse(e.nativeEvent.data);
    if (msg.type === 'ready') onReady?.();
    else if (msg.type === 'text') onText(msg.text);
    else if (msg.type === 'password') onPassword(msg.wrong);
    else onError(new Error(msg.message));
  };

  return (
    <View style={{ width: 0, height: 0, overflow: 'hidden' }}>
      <WebView
        ref={web}
        originWhitelist={['*']}
        source={{ html: PDF_HTML, baseUrl: 'https://localhost' }}
        onMessage={onMessage}
        onError={(e) => onError(new Error(e.nativeEvent.description))}
        javaScriptEnabled
      />
    </View>
  );
});

export default PdfTextReader;
