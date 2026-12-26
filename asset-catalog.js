// Pure data: shared by the runtime and the offline single-file packager.
// Placement tuples are [x, y, z, uniformScale, yaw, optionalStationId].
export const ASSET_DEFINITIONS = [
  // Summer-green lakeside mulberry replaces jarring out-of-season orange maple at pond north bank
  {id:'japanese-maple-d2fb29',path:'./assets/song-mulberry-tree.glb',source:'polyfork',placements:[[13.1,0,25.2,.88,.6]]},
  {id:'farmer-363820',path:'./assets/wuxia-hero.glb',source:'polyfork',kind:'farmer',nativeOutfit:true,nativeRig:true},
  {id:'song-bamboo-backpack',path:'./assets/song-bamboo-backpack.glb',source:'polyfork',kind:'sceneryTemplate'},
  // Five distinct Song-dynasty character rigs (replacing samurai, monk & European NPCs).
  {id:'farmer-304a43',path:'./assets/npc-laochen.glb',source:'polyfork',kind:'neighbor',nativeOutfit:true,nativeRig:true},
  {id:'npc-swordsman',path:'./assets/npc-shenqingya.glb',source:'polyfork',kind:'visitorRig',nativeRig:true},
  {id:'npc-painter',path:'./assets/npc-linxiyue.glb',source:'polyfork',kind:'visitorRig',nativeRig:true},
  {id:'npc-merchant',path:'./assets/npc-luyuke.glb',source:'polyfork',kind:'visitorRig',nativeRig:true},
  {id:'npc-herbalist',path:'./assets/npc-guqingyun.glb',source:'polyfork',kind:'visitorRig',nativeRig:true},
  // Curated Song-dynasty architectural templates for 4 garden sceneries + aqueduct stone bridge
  {id:'chinese-hexagonal-pavilion-09d04e',path:'./assets/polyfork/chinese-hexagonal-pavilion-09d04e.glb',source:'polyfork',kind:'sceneryTemplate'},
  {id:'chinese-zigzag-bridge-d8519e',path:'./assets/polyfork/chinese-zigzag-bridge-d8519e.glb',source:'polyfork',kind:'sceneryTemplate'},
  {id:'market-stall-94937d',path:'./assets/song-drying-shed.glb',source:'polyfork',kind:'sceneryTemplate'},
  {id:'camp-gate-2de13f',path:'./assets/song-moon-gate.glb',source:'polyfork',kind:'sceneryTemplate'},
  {id:'arched-stone-bridge-9474cf',path:'./assets/polyfork/arched-stone-bridge-9474cf.glb',source:'polyfork',kind:'sceneryTemplate'},
  {id:'oak-tree-50ee7c',path:'./assets/song-oak-tree.glb',source:'polyfork',kind:'oak'},
  {id:'grass-tuft-62e90c',path:'./assets/polyfork/grass-tuft-62e90c.glb',source:'polyfork',kind:'tuft'},
  {id:'wooden-barrel-6afab0',path:'./assets/polyfork/wooden-barrel-6afab0.glb',source:'polyfork',placements:[
    [21.8,.14,-18.2,1.08,.34],[-2.5,.14,-17.2,.95,.2]
  ]},
  {id:'split-log-bench-289780',path:'./assets/song-stool.glb',source:'polyfork',placements:[
    [-14.1,0,24.4,1.0,.36],[-13.2,0,24.8,1.0,-.42],[16.6,0,36.6,1.0,1.15]
  ]},
  {id:'kete-reed-basket-6ca36c',path:'./assets/polyfork/kete-reed-basket-6ca36c.glb',source:'polyfork',placements:[
    [9.0,0,2.3,1.35,.24],[18.2,.14,-15.8,1.25,-.3]
  ]},
  {id:'farm-dog-723730',path:'./assets/song-farm-dog.glb',source:'polyfork',kind:'dog',placements:[[4.6,0,-10.2,1.24,.3]]},
  {id:'compact-tractor-35b84b',path:'./assets/song-gear-cart.glb',source:'polyfork',kind:'tractor'},
  {id:'cargo-trailer-213847',path:'./assets/song-gear-trailer.glb',source:'polyfork',kind:'sceneryTemplate'},
  {id:'plum-tree-565179',path:'./assets/song-plum-tree.glb',source:'polyfork',placements:[
    [-8.2,0,17.2,1.10,.42],[-19.8,0,22.8,1.12,1.15],
    [3.8,0,-29.2,1.08,.38],[60.2,0,-19.2,1.10,1.1]
  ]},
  {id:'straw-bale-56facd',path:'./assets/polyfork/straw-bale-56facd.glb',source:'polyfork',placements:[
    [22.0,.14,-22.4,.86,.05],[23.1,.14,-22.8,.86,.2]
  ]},
  {id:'wheelbarrow-0f8406',path:'./assets/polyfork/wheelbarrow-0f8406.glb',source:'polyfork',kind:'woodenBarrow',placements:[
    [25.2,0,47.4,1.25,-.65],[18.0,.14,-13.9,1.25,Math.PI/2]
  ]},
  {id:'watering-can-b22758',path:'./assets/polyfork/watering-can-b22758.glb',source:'polyfork',kind:'wateringCan',placements:[
    [2.1,0,-2.55,1.45,.7,'well'],[29.1,0,18.4,1.45,-.4,'east-well']
  ]},
  // Modern hand water pumps removed to keep authentic Song-dynasty well courtyard.
  {id:'hemp-grain-sack-f91edc',path:'./assets/polyfork/hemp-grain-sack-f91edc.glb',source:'polyfork',kind:'grainSack',placements:[
    [18.4,.14,-19.0,.82,.12],[19.4,.14,-19.2,.80,-.18],
    [-29.6,0,16.6,.82,.28],[-29.0,0,15.5,.80,-.12],
    [-0.8,0,-32.4,.82,.25]
  ]},
  {id:'stream-water-wheel-ea2d68',path:'./assets/polyfork/stream-water-wheel-ea2d68.glb',source:'polyfork',kind:'waterWheel',placements:[
    [25.2,-.49,5.7,.85,0]
  ]},
  // Shared Polyfork wheelbarrow keeps the stable nativeCart runtime id/kind without duplicating GLB bytes.
  {id:'construction_wheelbarrow_metal_a01',path:'./assets/polyfork/wheelbarrow-0f8406.glb',source:'polyfork',kind:'nativeCart',placements:[
    [-20.1,.18,16.2,1.25,-.25]
  ]},
  // Single clean wooden bucket at each well (replaces duplicate well bucket clutter).
  {id:'bucket_utility_gray_a01',path:'./assets/polyfork/wooden-teoke-bucket-e65f35.glb',source:'polyfork',kind:'nativeBucket',placements:[
    [3.85,0,-4.35,1.22,.45,'well'],[30.2,0,18.0,1.22,-.35,'east-well']
  ]},
  // v2.0 Central Base Hub & Drone Fleet
  {id:'upgradeable-assembly-workbench-a18ff3',path:'./assets/song-workbench.glb',source:'polyfork',kind:'workbench',placements:[
    [-1.6,.14,-19.8,.92,0,'workshop']
  ]},
  {id:'survey-drone-7c71f9',path:'./assets/song-drone-harvester.glb',source:'polyfork',kind:'surveyDrone'},
  {id:'companion-drone-1d073f',path:'./assets/song-drone-nectar.glb',source:'polyfork',kind:'companionDrone'},
  // Lush Jiangnan bamboo groves replace dark jagged weeping willows along pond, waterwheel & north hub backdrop
  {id:'weeping-willow-55e38c',path:'./assets/polyfork/bamboo-grove-clump-7c747d.glb',source:'polyfork',tint:'#8fa372',placements:[
    [25.2,0,27.8,.62,.45],[25.8,0,32.6,.56,-1.4],[26.8,0,8.6,.58,-1.1],
    [1.6,0,-24.6,.64,.35],[15.2,0,-24.8,.68,-1.2],[-7.6,0,26.8,.58,.8]
  ]},
  // Broken segments of rustic Song-style wattle fencing framing key lane bends & garden borders
  {id:'wattle-fence-run-703830',path:'./assets/polyfork/wattle-fence-run-703830.glb',source:'polyfork',tint:'#a89675',placements:[
    [11.4,0,20.8,.78,1.52],[11.6,0,24.0,.76,1.46],
    [-16.8,0,11.0,.76,.08],[-20.0,0,11.2,.76,.04],
    [4.4,0,11.2,.72,.02],[-1.5,0,11.2,.72,-.04],
    [32.2,0,10.8,.76,1.54],[32.2,0,-15.8,.76,1.60]
  ]},
  // Blossom-tinted Song plum tree provides a single focal accent without crowding the tea pavilion.
  {id:'orchard-peach-tree-d20545',path:'./assets/song-plum-tree.glb',source:'polyfork',tint:'#f2d4cc',placements:[
    [-9.2,0,23.2,1.08,2.1]
  ]},
  {id:'taihu-scholar-rock-ccc7d3',path:'./assets/song-garden-rock.glb',source:'polyfork',placements:[
    [23.2,0,25.4,.68,.35],[-8.6,0,20.8,.66,.6],[17.2,0,-11.8,.52,.45]
  ]},
  {id:'twisted-pine-on-a-525dc7',path:'./assets/polyfork/twisted-pine-on-a-525dc7.glb',source:'polyfork',tint:'#8a9470',placements:[
    [23.6,0,-12.6,.80,-.9],[-20.8,0,25.8,.85,.75]
  ]},
  {id:'tsukubai-stone-basin-677586',path:'./assets/song-lotus-basin.glb',source:'polyfork',placements:[
    [-11.2,0,21.2,.95,-1.45]
  ]},
  {id:'azalea-bush-7bb14d',path:'./assets/polyfork/azalea-bush-7bb14d.glb',source:'polyfork',tint:'#c9a6a0',placements:[
    [21.4,0,25.4,.92,.6],[-7.6,0,18.2,.92,1.3],[2.2,0,5.8,.92,1.1],[-2.7,0,6.2,.88,2.4]
  ]},
  // Curated Song-style farmstead & craft-storytelling props
  {id:'grain-sheaf-stack-808486',path:'./assets/polyfork/grain-sheaf-stack-808486.glb',source:'polyfork',placements:[
    [22.6,.14,-16.2,.88,.3],[-29.8,0,19.4,.88,.5],[26.6,0,44.8,.92,.4]
  ]},
  {id:'open-woodshed-050a0a',path:'./assets/polyfork/open-woodshed-050a0a.glb',source:'polyfork',placements:[
    [22.2,0,-24.8,.92,Math.PI/2]
  ]},
  {id:'song-tea-table',path:'./assets/song-tea-table.glb',source:'polyfork',placements:[
    [-12.5,0,18.5,1.0,.35,'plum-table']
  ]},
  {id:'clay-wine-jar-8eea26',path:'./assets/song-ceramic-jar.glb',source:'polyfork',placements:[
    [-0.4,.14,-17.0,.86,.65],[22.2,.14,-14.2,.98,.2],[-1.2,0,-34.0,.90,.3]
  ]},
  {id:'mulberry-tree-032f4e',path:'./assets/song-mulberry-tree.glb',source:'polyfork',placements:[
    [-20.4,0,19.8,.84,.6]
  ]},
  // Silkworm tray rack removed from open lawn for seasonal & indoor accuracy.
  // Relocated from duplicate well slots to sluice & compost work areas.
  {id:'wooden-teoke-bucket-e65f35',path:'./assets/polyfork/wooden-teoke-bucket-e65f35.glb',source:'polyfork',placements:[
    [11.5,0,1.8,1.08,.6],[23.8,0,46.8,1.05,-.4]
  ]},
  {id:'compost-heap-dfec38',path:'./assets/polyfork/compost-heap-dfec38.glb',source:'polyfork',placements:[
    [19.4,0,46.8,1.38,0],[22.4,0,46.8,1.38,-.05]
  ]},
  // Stage-2 curated Song-dynasty architecture & pastoral storytelling additions (Polyfork CC BY 4.0)
  {id:'chinese-garden-wall-d2f1a1',path:'./assets/polyfork/chinese-garden-wall-d2f1a1.glb',source:'polyfork',placements:[
    [-1.5,0,-24.4,1.0,0],[18.6,0,-25.0,1.0,0],[-12.2,0,15.2,1.0,0],[-9.2,0,15.2,1.0,0],
    [21.6,0,-25.0,.95,0]
  ]},
  {id:'chinese-scholar-tree-059fce',path:'./assets/polyfork/chinese-scholar-tree-059fce.glb',source:'polyfork',tint:'#7f9468',placements:[
    [5.4,0,-25.8,.78,.5],[-18.8,0,26.8,.82,1.7],[26.2,0,-28.6,.76,-.6]
  ]},
  {id:'stone-lantern-d56d0a',path:'./assets/polyfork/stone-lantern-d56d0a.glb',source:'polyfork',placements:[
    [4.8,0,-10.8,1.05,0],[12.2,0,-10.8,1.05,0],
    [10.4,.24,-31.8,.92,0],[22.6,.24,-31.8,.92,0],
    [12.2,0,28.4,1.0,.2],[22.6,0,4.9,.95,-.3]
  ]},
  {id:'ox-cart-c12bca',path:'./assets/polyfork/ox-cart-c12bca.glb',source:'polyfork',placements:[
    [22.4,0,-11.8,.88,-1.35],[-27.4,0,17.8,.92,.75]
  ]},
];
