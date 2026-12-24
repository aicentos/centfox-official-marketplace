import csv,base64,math,html
from pathlib import Path
def render(out,dest):
    d=out['geometry'];c=out['inputs'];shaft=out['shaft']
    R=d['impeller']/2;rad=R+41;b=R+34;pocket=R+2
    with (dest/'holes.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f);w.writerow(['序号','Y_mm','Z相对轴线_mm','孔径_mm'])
        for i,(y,z) in enumerate(out['holes'],1):w.writerow([i,y,z,6.8])
    def image(k):return 'data:image/png;base64,'+base64.b64encode((dest/(k+'.png')).read_bytes()).decode()
    cards=''
    for k,name in [('cover','前泵盖 · 止口底面均压'),('impeller','叶轮 · 离心载荷')]:
        a=out[k]
        cards+=f'<article><h3>{name}</h3><img src="{image(k)}"><p>{a["elements"]:,} 个四面体　最大位移 {a["max_mm"]:.6f} mm</p>单元峰值 {a["peak_MPa"]:.3f} MPa　P95 {a["element_p95_MPa"]:.3f} MPa</article>'
    holes=''.join(f'<circle cx="{y}" cy="{-z}" r="3.4"/>' for y,z in out['holes'])
    sec=''
    for s in (-1,1):
        for y,Y,t in [(11,pocket,7.4),(pocket,b-3.4,8),(b+3.4,rad,8)]:
            sec+=f'<rect x="0" y="{min(y*s,Y*s)}" width="{t}" height="{Y-y}" fill="url(#h)"/>'
    table=''.join(f'<tr><td>{i}</td><td>{y:g}</td><td>{z:.3f}</td></tr>' for i,(y,z) in enumerate(out['holes'],1))
    notes=' · '.join(html.escape(str(x['field']))+' '+x['status'] for x in out['checks']) or '缺少受控条款，未判定'
    tag='演示假设' if c['demo'] else '用户输入，待核验'
    doc=f"""<!doctype html><meta charset="utf-8"><title>联动整机 · 结构初筛</title>
<style>body{{max-width:1060px;margin:3% auto;padding:0 3%;font:16px/1.55 system-ui;color:#15314a}}small,h3{{color:#066863}}article,aside{{border:1px solid #d1dddf;padding:16px;border-radius:10px}}section{{display:grid;grid-template-columns:1fr 1fr;gap:16px}}img,svg{{width:100%}}table{{border-collapse:collapse;width:100%}}td,th{{padding:4px;border-bottom:1px solid #cce0e3;text-align:right}}aside{{background:#fff6df}}@media print{{.sheet{{break-before:page}}}}@media(max-width:700px){{section{{display:block}}}}</style>
<small>PUMP 18　/　{out['step_sha256'][:16]}　/　{tag}</small>
<h1>Ø{d['impeller']:g} 叶轮与前盖　结构试算</h1>
<aside>仅供研发复核。网格敏感性需另行检查，未证明应力收敛。前盖六孔壁全固定，叶轮轴孔全固定。忽略螺栓预紧、接触、流固耦合与温升。峰值受约束与网格影响，色标在单元第 99 百分位截断。</aside>
<p>材料 {html.escape(c['material'])}　弹性模量 {c['E_MPa']} MPa　泊松比 {c['nu']}　密度 {c['density_kgm3']} kg/m³　压差 {c['pressure_MPa']} MPa　{d['rpm']} rpm</p>
<section>{cards}</section><h2>轴系简化计算</h2>
<p>轴左端施加 {c['radial_N']} N 径向力。两支点反力 {shaft['reaction_N'][0]:.2f} N 和 {shaft['reaction_N'][1]:.2f} N，正负表示方向。轴端挠度 {shaft['tip_mm']:.6f} mm，解析复核 {shaft['analytical_mm']:.6f} mm。</p>
<p>裸轴前三阶弯曲频率 {' / '.join(f'{x:.1f}' for x in shaft['bare_Hz'])} Hz。未计转子、叶轮质量和轴承柔度，不能作为整机临界转速。</p><p>规则核对　{notes}</p>
<div class="sheet"><small>P001　/　单位 mm　/　按联动模板重绘</small><h1>前泵盖　孔位与 A–A 轴向剖面</h1>
<svg viewBox="0 0 432 250"><defs><pattern id="h" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 3L3 0" stroke="#608796" stroke-width=".3"/></pattern></defs>
<g fill="none" stroke="#183d54" stroke-width=".65" transform="translate(114 120)">
<circle r="{rad}"/><rect x="{-R-27}" y="{-R-35}" width="26" height="{R+35}" fill="white" stroke="none"/>
<path d="M{-R-27} {-math.sqrt(rad**2-(R+27)**2)} V{-R-35} H{-R-1} V{-math.sqrt(rad**2-(R+1)**2)}"/>
<circle r="11"/>{holes}<g stroke-dasharray="4 2" stroke="#108d88"><circle r="{b}"/><circle r="{pocket}"/><path d="M-108 0H108 M0 -103V103"/></g>
<g transform="translate(163 0)">{sec}</g></g>
<g fill="#183d54" font-size="6"><text x="6" y="116">A</text><text x="217" y="116">A</text>
<text x="65" y="235">基圆 Ø{2*rad:g}　中心孔 Ø22</text><text x="274" y="14">A–A</text>
<text x="300" y="51">6 × Ø6.8 通孔</text><text x="300" y="63">分布圆 Ø{2*b:g}　均布 60°</text>
<text x="300" y="111">中心孔 Ø22</text><text x="300" y="149">背面止口 Ø{2*pocket:g} 深 0.6</text>
<text x="300" y="164">板厚 8　余厚 7.4</text><text x="300" y="190">剖面横向为轴向 X</text></g></svg>
<section><table><tr><th>孔号</th><th>Y</th><th>Z 相对轴线</th></tr>{table}</table>
<article>孔心取自 STEP，坐标原点为中心孔轴线，正 Y 向右，正 Z 向上。轮廓及剖面按 H37 模板参数绘制，显示比例自适应。<p>图号、版次、材料牌号、粗糙度、形位公差和批准签字待补。不得据此加工。</p></article></section></div>"""
    (dest/'review.html').write_text(doc,encoding='utf8')
