import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { getGameData } from '../data';
import { fillFieldProps } from '../data/fieldProps';
import { fieldWalk } from '../minigames/field/map';
import { canStand } from '../world/walk';
it('x',()=>{const d=getGameData();fillFieldProps(d);const f=d.fieldById['field.flatrock']!;const w=fieldWalk(f,13);
const o=[f.fire,f.meets.at,...f.doors.map(v=>v.at),...f.secrets.map(v=>v.at),f.work!.at,...(f.road?[f.road.at]:[]),...f.nodes.spots,...f.foes.spots];
const out:[number,string][]=[];
for(let y=500;y<1450;y+=10)for(let x=60;x<900;x+=10){if(!canStand(w.def,x,y+12,13))continue;const m=Math.min(...o.map(p=>Math.hypot(p[0]!-x,p[1]!-y)));const near=f.props.filter(p=>p.kind!=='flower'&&Math.abs(p.x-x)<62&&p.y>y-115&&p.y<y+30).length;if(m>78)out.push([near,`${x},${y}:${Math.round(m)}/${near}`])}
writeFileSync('/tmp/claude-0/s/342372702149/scratchpad/spots.txt',out.sort((a,b)=>a[0]-b[0]).slice(0,60).map(v=>v[1]).join(' '))});
