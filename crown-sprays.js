// Sample the authored green crown faces, never the trunk. Each sample grows a
// folded spray with a dark underside and a few lit leaves beyond the silhouette.
// Built once per species; nearby placements instance the same mesh.
import * as THREE from 'three';
export function crownSprays(geo){
  const pos=geo.attributes.position,col=geo.attributes.color,idx=geo.index;
  if(!col)return null;
  const p=[],c=[],a=new THREE.Vector3(),b=a.clone(),d=a.clone(),v=a.clone(),w=a.clone(),n=a.clone(),q=a.clone(),side=a.clone(),leaf=a.clone(),base=a.clone(),tip=a.clone(),mid=a.clone(),l=a.clone(),r=a.clone(),h=a.clone(),tint=new THREE.Color();
  let seed=8191;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function tri(x,y,z,shade){for(const pt of [x,y,z]){p.push(pt.x,pt.y,pt.z);c.push(tint.r*shade,tint.g*shade,tint.b*shade);}}
  for(let f=0;f<(idx?.count??pos.count);f+=3){const i=idx?idx.getX(f):f,j=idx?idx.getX(f+1):f+1,k=idx?idx.getX(f+2):f+2;
    if(pos.getY(i)<1.45||col.getY(i)<col.getX(i)*.94||col.getY(i)<col.getZ(i)*1.22)continue;
    a.fromBufferAttribute(pos,i);b.fromBufferAttribute(pos,j);d.fromBufferAttribute(pos,k);v.subVectors(b,a);w.subVectors(d,a);n.crossVectors(v,w);const area=n.length()*.5;n.normalize();
    const count=Math.min(15,Math.floor(area*14+rnd()));for(let t=0;t<count;t++){
      let u=rnd(),z=rnd();if(u+z>1){u=1-u;z=1-z;}q.copy(a).addScaledVector(v,u).addScaledVector(w,z).addScaledVector(n,.012);
      tint.setRGB(col.getX(i)*1.04+.023,col.getY(i)*1.06+.025,col.getZ(i)*.94+.009);const phi=Math.atan2(n.z,n.x)+(rnd()-.5)*1.5;
      const reach=.077+.14*rnd();for(let m=0;m<5;m++){
        const ang=phi+(m-2)*.55;leaf.set(Math.cos(ang),.24+.35*rnd()-Math.abs(m-2)*.17,Math.sin(ang)).normalize();side.set(-leaf.z,0,leaf.x).normalize();
        base.copy(q).addScaledVector(n,.015*m);tip.copy(base).addScaledVector(leaf,reach*(.8+.5*rnd()));mid.copy(base).lerp(tip,.52);h.copy(mid);h.y+=.03;
        l.copy(mid).addScaledVector(side,.049+reach*.09);r.copy(mid).addScaledVector(side,-.045-reach*.09);const shade=.78+.37*rnd();tri(base,l,h,shade);tri(l,tip,h,shade*1.06);tri(base,h,r,shade*.88);tri(h,tip,r,shade*.93);
      }
    }
  }
  if(!p.length)return null;const out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.Float32BufferAttribute(p,3));out.setAttribute('color',new THREE.Float32BufferAttribute(c,3));out.computeVertexNormals();out.computeBoundingSphere();return out;
}
