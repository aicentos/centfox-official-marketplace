#!/usr/bin/env node
// 系统环境检测：精简包不随包运行时，缺什么报什么并给安装提示。
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const has = (cmd, args = ['--version']) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 10000 });
  return r.status === 0 ? String(r.stdout || r.stderr).split('\n')[0].trim() : null;
};
const rows = [];
const nodeMajor = Number(process.versions.node.split('.')[0]);
rows.push(['Node.js >= 18（必需）', nodeMajor >= 18, process.version, 'https://nodejs.org 下载 LTS']);
const py = has('python3') || has('python');
rows.push(['Python 3（参数重建）', !!py, py || '未找到', 'brew install python3 / python.org']);
let pyMods = false;
if (py) pyMods = spawnSync('python3', ['-c', 'import gmsh,numpy,shapely,matplotlib'], { timeout: 20000 }).status === 0;
rows.push(['Python 建模依赖 gmsh/numpy/shapely/matplotlib', pyMods, pyMods ? 'ok' : '缺失', 'pip3 install gmsh numpy shapely matplotlib scipy']);
const foam = has('simpleFoam', ['-help']) !== null || !!process.env.PUMP_FOAM;
rows.push(['OpenFOAM（CFD，可选）', foam, foam ? 'ok' : '未找到', 'openfoam.org 安装，或设置 PUMP_FOAM 环境变量']);
const fc = has('FreeCAD') || has('freecad') || fs.existsSync('/Applications/FreeCAD.app');
rows.push(['FreeCAD（FCStd/TechDraw，可选）', !!fc, fc ? 'ok' : '未找到', 'freecad.org 下载安装']);
const dxf = has('dxf2dwg', ['--help']) !== null;
rows.push(['libredwg dxf2dwg（DWG 写出，可选）', dxf, dxf ? 'ok' : '未找到', 'brew install libredwg / apt install libredwg-tools']);
const wasm = fs.existsSync(path.join(__dirname, 'pump-shape/node_modules/replicad-opencascadejs'));
rows.push(['随包 CAD wasm 内核', wasm, wasm ? 'ok' : '缺失', '重新安装本技能包']);
for (const [name, ok, ver, hint] of rows) console.log(`${ok ? '✓' : '✗'} ${name}: ${ver}${ok ? '' : ' → ' + hint}`);
process.exitCode = nodeMajor >= 18 && wasm ? 0 : 1;
