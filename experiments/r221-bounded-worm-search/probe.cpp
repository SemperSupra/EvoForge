// Exact lowered integration pass, not whole-world locomotion.
#include "arena.generated.cpp"
#include <cassert>
#include <cstdio>
static u32 inst(u32 op,u32 dst,u32 a,u32 b){return op|(dst<<3)|(a<<6)|(b<<9);}
static void seed(u32 seedValue,u32 mode,u32 active,u32 water){
 std::memset(&params,0,sizeof(params));std::memset(nodes,0,sizeof(nodes));std::memset(creatures,0,sizeof(creatures));std::memset(genomes,0,sizeof(genomes));std::memset(stats,0,sizeof(stats));std::memset(floraGrid,0,sizeof(floraGrid));std::memset(scentGrid,0,sizeof(scentGrid));
 u32 sp=mode==5?3u:0u;params.totalNodes=10;params.totalCreatures=1;params.seed=seedValue;params.simTick=25;params.arena.radius=9.5f;params.nodeRadius=.12f;params.multi.waterLevel=water?2.f:-1.f;params.multi.waterVisc=.2f;params.multi.ambientTemp=22.f;params.multi.gravityScale=1.f;params.dayCycle.z=1.f;params.spTuning[sp].maxSpeed=.55f;params.spTuning[sp].senseGain=.65f;
 creatures[0].species=sp;creatures[0].energy=1000;creatures[0].generation=1;creatures[0].lineageId=42;creatures[0].firstNode=0;creatures[0].nodeCount=10;
 for(u32 j=0;j<10;j++){nodes[j].pos=vec4(-float(j)*.22f,.6f,0.f,1.f);nodes[j].prev=vec4(-float(j)*.22f,.6f,0.f,float(sp));nodes[j].nodeMeta=uvec4(0,j,j?j-1:0xffffffffu,j<9?j+1:0xffffffffu);nodes[10+j]=nodes[j];}
 genomes[0].diet=vec4(.20f,.2f,.2f,.2f);genomes[0].traits=vec4(10,.65f,0.f,.7f);genomes[0].physio=vec4(22,.65f,.85f,.2f);
 // Force fixture outputs: known speed, no turn, explicit ambush or movement, zero/high unused w.
 for(u32 i=0;i<16;i++)genomes[0].brain[i]=inst(4,7,7,7);
 genomes[0].brain[0]=inst(1,6,7,7); // r6=0
 genomes[0].brain[1]=inst(4,0,7,7); // speed register=1
 genomes[0].brain[2]=inst(4,1,6,6); // turn=0
 genomes[0].brain[3]=inst(4,2,mode==2?7:6,mode==2?7:6); // ambush if mode2
 genomes[0].brain[4]=active?inst(4,3,7,7):inst(1,3,6,7); // w=1 or 0
 for(u32 i=0;i<16384;i++)floraGrid[i]=100u;
 u32 g=worldToGridIdx(vec2(0,0));if(mode==1)floraGrid[g+1]=500u;
 if(mode==3){params.designatorScope=uvec4(1,0,0,1);params.designator=vec4(0,0,1,0);}
 if(mode==4){params.designatorScope=uvec4(1,0,0,0);params.targetPos=vec4(0,.6f,0,0);}
}
static u32 hashWords(const u32* p,size_t n){u32 h=2166136261u;for(size_t i=0;i<n;i++){h^=p[i];h*=16777619u;}return h;}
static void hexBytes(const void* p,size_t n){auto b=static_cast<const unsigned char*>(p);for(size_t i=0;i<n;i++)std::printf("%02x",b[i]);}
int main(){
 assert(arena_size(8)==39112);
 for(auto seedValue:{42u,314159u,271828u,8675309u})for(u32 mode=0;mode<6;mode++)for(u32 active=0;active<2;active++)for(u32 water=0;water<2;water++){
  seed(seedValue,mode,active,water);
  Node initial[10];std::memcpy(initial,nodes,sizeof(initial));for(u32 i=0;i<10;i++)integrateVerlet(uvec3(i,0,0));
  assert(creatures[0].energy==1000);
  float sum=0,maxd=0;
  for(u32 i=0;i<10;i++){float dx=nodes[i].pos.x-initial[i].pos.x,dz=nodes[i].pos.z-initial[i].pos.z,dy=nodes[i].pos.y-initial[i].pos.y;float d=std::sqrt(dx*dx+dz*dz);assert(std::isfinite(d)&&std::isfinite(dy));sum+=d;maxd=std::max(maxd,d);}
  std::printf("%u,%u,%u,%u,%.9g,%.9g,%u,",seedValue,mode,active,water,double(sum/10),double(maxd),creatures[0].energy);
  hexBytes(nodes,sizeof(initial));std::printf(",");std::printf("%u,%u\n",hashWords(floraGrid,16384),hashWords(scentGrid,16384*5));
 }
}
