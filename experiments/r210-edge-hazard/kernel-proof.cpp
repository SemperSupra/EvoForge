// Run actual generated serial compute, not a separately invented ecology model.
#include "arena.generated.cpp"
#include <cassert>
#include <cstdio>
struct R{u32 energy,debit,exposure,fall,exported;};
R trial(float radial,u32 band,u32 hazard,u32 initial,u32 ticks,bool open=false,float y=2.f){
  std::memset(&params,0,sizeof(params));std::memset(nodes,0,sizeof(nodes));
  std::memset(creatures,0,sizeof(creatures));std::memset(stats,0,sizeof(stats));
  params.totalNodes=1;params.totalCreatures=1;params.arena.radius=10.f;
  params.multi.gravityScale=1.f;params.spTuning[0].burn=.25f;
  params.boundaryClimate.x=open?1.f:0.f;params.weatherForce.w=float(band*101u+hazard);
  creatures[0].energy=initial;creatures[0].firstNode=0;creatures[0].nodeCount=1;
  nodes[0].pos=vec4(radial,y,0,1);
  for(u32 t=0;t<ticks;t++){params.simTick=t;updateEcology(uvec3(0,0,0));}
  return {creatures[0].energy,stats[46],stats[47],creatures[0].pad,stats[42]};
}
int main(){
  assert(arena_size(0)==752&&arena_size(8)==192);
  // Fixed known radii/energies; basal cost 1 per tick. No heat/food.
  auto safe=trial(9.5f,10,0,100,1);assert(safe.energy==99&&safe.debit==0&&safe.exposure==1);
  auto mild=trial(9.5f,10,25,100,1);assert(mild.energy==98&&mild.debit==1);
  auto moderate=trial(9.5f,10,50,100,1);assert(moderate.energy==97&&moderate.debit==2);
  auto severe=trial(9.5f,10,100,100,1);assert(severe.energy==95&&severe.debit==4);
  auto inner=trial(8.f,10,100,100,1);assert(inner.energy==99&&inner.debit==0&&inner.exposure==0);
  auto wide=trial(8.75f,25,100,100,1);assert(wide.energy==95&&wide.debit==4&&wide.exposure==1);
  auto narrow=trial(8.75f,5,100,100,1);assert(narrow.energy==99&&narrow.debit==0&&narrow.exposure==0);
  auto rim=trial(10.f,10,100,100,1);assert(rim.energy==91&&rim.debit==8);
  auto low=trial(10.f,10,100,3,1);assert(low.energy==0&&low.debit==2);
  auto repeated=trial(9.5f,10,100,100,5);assert(repeated.energy==75&&repeated.debit==20&&repeated.exposure==5);
  auto fallen=trial(10.3f,10,100,100,1,true,-10.f);assert(fallen.energy==0&&fallen.debit==0&&fallen.exposure==0&&fallen.fall==2&&fallen.exported==100);
  auto zero=trial(9.5f,10,100,0,1);assert(zero.energy==0&&zero.debit==0&&zero.exposure==0);
  std::puts("{\"status\":\"PASS\",\"checks\":12,\"uniformBytes\":752,\"statsBytes\":192,\"scope\":\"actual generated serial kernel fixed-state controls; no dynamic ecology acceptance\"}");
}
