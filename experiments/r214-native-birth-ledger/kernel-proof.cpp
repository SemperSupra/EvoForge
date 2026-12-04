#include "arena.generated.cpp"
#include <cassert>
#include <cstdio>
static void seed(){
 std::memset(&params,0,sizeof(params));std::memset(nodes,0,sizeof(nodes));std::memset(creatures,0,sizeof(creatures));std::memset(genomes,0,sizeof(genomes));std::memset(stats,0,sizeof(stats));
 params.totalNodes=2;params.totalCreatures=2;params.arena.radius=9.5f;params.seed=42;params.simTick=15;params.eco.mutationRate=.12f;params.spTuning[0].splitThreshold=2.f;
 creatures[0].species=0;creatures[0].energy=5000;creatures[0].generation=1;creatures[0].lineageId=42;creatures[0].firstNode=0;creatures[0].nodeCount=1;
 creatures[1].species=0;creatures[1].firstNode=1;creatures[1].nodeCount=1;nodes[0].pos=vec4(0,1,0,1);nodes[1].prev.w=7;nodes[5].pos=vec4(0,0,0,1);nodes[5].nodeMeta.x=1;
 genomes[0].affinity=vec4(.1f,.2f,.3f,.4f);genomes[0].diet=vec4(.4f);genomes[0].traits=vec4(10,.6f,.2f,1);genomes[0].physio=vec4(20,.5f,.8f,.2f);
 for(u32 j=0;j<16;j++)genomes[0].brain[j]=j*1234u;
}
static void check(u32 ix,u32 tick,u32 before){
 const auto* r=stats+50+ix*76;assert(r[0]==tick&&r[1]==0&&r[2]==0&&r[3]==1&&r[4]==tick&&r[5]==0&&r[6]==2&&r[7]==42);
 assert(r[8]==before&&r[9]+r[10]==before&&r[10]==creatures[1].energy&&r[9]==creatures[0].energy&&r[11]==bitcast<u32>(params.eco.mutationRate));
 assert(!std::memcmp(r+12,&genomes[0],128)&&!std::memcmp(r+44,&genomes[1],128));
}
int main(){
 assert(arena_size(8)==39112);
 seed();reproduce();assert(stats[48]==1&&stats[49]==0);check(0,15,5000);
 u32 saved[76];std::memcpy(saved,stats+50,sizeof(saved));CreatureGenome child=genomes[1];CreatureState a=creatures[0],b=creatures[1];Node n=nodes[1];
 // A real reuse of the same creature slot at another tick.
 creatures[0].energy=5000;creatures[1].energy=0;nodes[1].pos.w=0;nodes[1].prev.w=7;params.simTick=30;
 reproduce();assert(stats[48]==2&&stats[49]==0);check(1,30,5000);assert(!std::memcmp(saved,stats+50,sizeof(saved)));
 // Overflow records a gap but must not alter reproduction.
 seed();stats[48]=128;stats[50]=777;reproduce();
 assert(stats[48]==128&&stats[49]==1&&stats[50]==777);
 assert(!std::memcmp(&child,&genomes[1],128)&&!std::memcmp(&a,&creatures[0],32)&&!std::memcmp(&b,&creatures[1],32)&&!std::memcmp(&n,&nodes[1],48));
 // Zero-mutation is recorded truthfully even if preexisting diet normalization changes a word.
 seed();params.eco.mutationRate=0;reproduce();check(0,15,5000);assert(stats[61]==0);
 // No available slot -> no event; telemetry clear does not touch ledger prefix.
 params.simTick=16;creatures[0].energy=5000;reproduce();assert(stats[48]==1);
 for(u32 i=0;i<64;i++)clearGrid(uvec3(i,0,0));assert(stats[48]==1&&stats[49]==0);
 std::puts("{\"status\":\"PASS\",\"checks\":[\"actual reproduction\",\"parent-child raw genomes\",\"energy split\",\"slot reuse\",\"immutable prefix\",\"overflow with unchanged reproduction\",\"zero mutation value\",\"no event without slot\",\"telemetry clear retention\"],\"scope\":\"fixed-state generated serial kernel controls; no death or feeding trace\"}");
}
