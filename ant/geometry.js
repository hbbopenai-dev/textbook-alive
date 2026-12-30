/* 单位为厘米。模型坐标与屏幕投影分开，浏览器和离线测试共用。 */
(function (root) {
  "use strict";
  const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const exact = n => Number.isInteger(Math.sqrt(n)) ? String(Math.sqrt(n)) : "√" + n;

  function routes([a, b, c]) {
    return [[a,b,c], [a,c,b], [b,c,a]].map(([p,q,r], id) => {
      const d2 = (p + q) ** 2 + r ** 2;
      return {id, p, q, r, d2, length: exact(d2), cross: p / (p + q)};
    });
  }

  // x 沿公共棱 EF。前面 ACFE 固定，上面 EFBD 绕 EF 转过 0~90°。
  function frame({p,q,r,cross}, open) {
    const angle = open * Math.PI / 2;
    const y = p + q * Math.sin(angle), z = open === 1 ? 0 : q * Math.cos(angle);
    const A = [0,0,0], C = [r,0,0], E = [0,p,0], F = [r,p,0];
    const D = [0,y,z], B = [r,y,z], P = [r*cross,p,0];
    // 按展开图的路程等分。两段过棱的时刻一般不在全程的一半。
    const at = t => t <= cross ? lerp(A, P, t/cross) : lerp(P, B, (t-cross)/(1-cross));
    return {A, C, E, F, D, B, P, at};
  }
  const api = {routes, frame, exact, lerp};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.AntGeometry = api;
})(globalThis);
