// Invoke the actual lowered R214 reproduce() on matched controlled worlds.
#include "arena.generated.cpp"
#include <cassert>
#include <cstdio>
static void seed(u32 sp,u32 seedValue,float rate,u32 dietVariant){
 std::memset(&params,0,sizeof(params));std::memset(nodes,0,sizeof(nodes));std::memset(creatures,0,sizeof(creatures));std::memset(genomes,0,sizeof(genomes));std::memset(stats,0,sizeof(stats));
 params.totalNodes=2;params.totalCreatures=2;params.arena.radius=9.5f;params.seed=seedValue;params.simTick=15;params.eco.mutationRate=rate;params.spTuning[sp].splitThreshold=2.f;
 creatures[0].species=sp;creatures[0].energy=5001;creatures[0].generation=1;creatures[0].lineageId=42;creatures[0].firstNode=0;creatures[0].nodeCount=1;
 creatures[1].species=sp;creatures[1].firstNode=1;creatures[1].nodeCount=1;nodes[0].pos=vec4(0,1,0,1);nodes[1].prev.w=7;nodes[5].pos=vec4(0,0,0,1);nodes[5].nodeMeta.x=1;
 const vec4 diets[]={vec4(1.30f,.15f,.10f,.05f),vec4(.05f,.15f,.85f,.55f),vec4(.05f,.20f,.90f,.45f),vec4(.45f,.85f,.20f,.10f),vec4(.05f,.25f,1.f,.30f),vec4(.95f,.35f,.20f,.10f)};
 genomes[0].affinity=vec4(.1f,.2f,.3f,.4f);
 genomes[0].diet=dietVariant?vec4(.05f,.15f,.20f,.25f):diets[sp];
 genomes[0].traits=vec4(10,.6f,.2f,1);genomes[0].physio=vec4(20,.5f,.8f,.2f);
 for(u32 j=0;j<16;j++)genomes[0].brain[j]=seedValue+sp*104729u+j*2654435761u;
}
static void hexBytes(const void* p,size_t n){auto b=static_cast<const unsigned char*>(p);for(size_t i=0;i<n;i++)std::printf("%02x",b[i]);}
int main(){
 assert(arena_size(8)==39112);
 for(auto seedValue:{42u,314159u,271828u,8675309u})for(u32 sp=0;sp<6;sp++)for(u32 dv=0;dv<2;dv++)for(float rate:{0.f,.12f,.4f}){
  seed(sp,seedValue,rate,dv);CreatureGenome parent=genomes[0];reproduce();
  assert(stats[48]==1&&stats[49]==0);assert(creatures[0].energy+creatures[1].energy==5001);
  assert(creatures[1].species==sp&&creatures[1].generation==2&&creatures[1].birthTick==15&&creatures[1].lineageId==42);
  assert(!std::memcmp(&parent,&genomes[0],128));assert(!std::memcmp(stats+62,&parent,128)&&!std::memcmp(stats+94,&genomes[1],128));
  assert(stats[61]==bitcast<u32>(rate));
  std::printf("%u,%u,%u,%u,",seedValue,sp,dv,bitcast<u32>(rate));hexBytes(&parent,128);std::printf(",");hexBytes(&genomes[1],128);std::printf(",");hexBytes(creatures,64);std::printf(",");hexBytes(&nodes[1],48);std::puts("");
 }
}
