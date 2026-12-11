"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { useActiveSession } from "@/hooks/useActiveSession";
import { useDatasetMetadataQuery, useLandingResultsQuery, useLayersQuery, useTerrainGridQuery } from "@/hooks/useLunarisQueries";
import { lunarisApi } from "@/lib/api/client";
import { useWorkspaceStore } from "@/stores/workspaceStore";

type Camera = "Cinematic" | "Orbital" | "Spacecraft" | "Surface";
type Quality = "Performance" | "Balanced" | "Cinematic";

export default function MissionSimulator() {
  const { effectiveAnalysisId, effectiveDatasetId, activeAnalysis } = useActiveSession();
  const selected = useWorkspaceStore(s => s.selectedCandidateId);
  const landing = useLandingResultsQuery(effectiveAnalysisId);
  const layers = useLayersQuery(effectiveAnalysisId);
  const metadata = useDatasetMetadataQuery(effectiveDatasetId);
  const dem = useTerrainGridQuery(effectiveAnalysisId, 4, metadata.data?.has_dem === true);
  const raw = landing.data?.latest ?? landing.data?.results?.[0];
  const result = raw && "candidates" in raw ? raw : null;
  const candidate = (result?.candidates.length ? result.candidates : result?.exploratory_candidates)?.find(c => c.candidate_id === selected);
  const ortho = layers.data?.layers.find(l => l.layer_id === "orthomosaic");
  const site = useMemo(() => {
    const data = metadata.data;
    if (!activeAnalysis || !result || !candidate || !ortho || !data || result.stale ||
        result.analysis_id !== activeAnalysis.analysis_id || result.revision_id !== activeAnalysis.active_revision_id ||
        result.hazard_version !== activeAnalysis.hazard_version || data.dataset_id !== activeAnalysis.dataset_id ||
        layers.data?.analysis_id !== activeAnalysis.analysis_id || !data.gsd_m_per_px || data.gsd_m_per_px <= 0 ||
        (data.has_dem && dem.isPending)) return null;
    const [x,y] = candidate.center_px;
    const { x_m, y_m, theta_deg } = candidate.evaluation;
    const footprint = candidate.buffered_polygon_projected_m;
    if (![x,y,x_m,y_m,theta_deg].every(Number.isFinite) || !footprint.length ||
        x < 0 || x >= data.width_px || y < 0 || y >= data.height_px) return null;
    const axes = theta_deg*Math.PI/180;
    const corners = [...candidate.body_polygon_projected_m,...candidate.foot_polygons_projected_m.flat()];
    const local = corners.map(([x,y]) => [
      (x-x_m)*Math.cos(axes)+(y-y_m)*Math.sin(axes),
      -(x-x_m)*Math.sin(axes)+(y-y_m)*Math.cos(axes)
    ]);
    const extent = (axis:number) => Math.max(...local.map(p=>p[axis]))-Math.min(...local.map(p=>p[axis]));
    const spanX=extent(0), spanY=extent(1), span=Math.max(spanX,spanY);
    if (![spanX,spanY].every(v=>Number.isFinite(v)&&v>0)) return null;
    return {width:data.width_px,height:data.height_px,pixel:candidate.center_px,projected:[x_m,y_m],
      theta:theta_deg,span,spanX,spanY,gsd:data.gsd_m_per_px,lonLat:result.coordinate_system_mode==="lunar_georeferenced"?candidate.center_lunar_lon_lat_deg:null,
      image:lunarisApi.buildLayerPreviewUrl(activeAnalysis.analysis_id,"orthomosaic",{version:ortho.artifact_version,maxDim:2048}),
      grid:dem.data?.analysis_id===activeAnalysis.analysis_id?dem.data:null};
  },[activeAnalysis,candidate,dem.data,dem.isPending,layers.data,metadata.data,ortho,result]);
  const host=useRef<HTMLDivElement>(null), frame=useRef<HTMLIFrameElement>(null);
  const [camera,setCamera]=useState<Camera>("Cinematic"),[quality,setQuality]=useState<Quality>("Balanced");
  const [time,setTime]=useState(0),[playing,setPlaying]=useState(false),[ready,setReady]=useState(false);
  const [credits,setCredits]=useState(false);
  const [muted,setMuted]=useState(true);
  const scrubbing=useRef(false);
  const [speed,setSpeed]=useState(1),[terrain,setTerrain]=useState(""),[error,setError]=useState("");
  function command(controls:Record<string,unknown>) { frame.current?.contentWindow?.postMessage({odyssey:true,controls},window.location.origin); }
  const sceneKey=site ? [result?.result_id, selected, ortho?.artifact_version, site.grid?.stride ?? "plane"].join("/") : null;
  useEffect(()=>{
    setReady(false);setTime(0);setPlaying(false);setError("");
    function receive(e:MessageEvent){
      if(e.origin!==window.location.origin || e.source!==frame.current?.contentWindow || !e.data?.odyssey)return;
      if(e.data.type==="ready")setReady(true);
      if(e.data.type==="error")setError(String(e.data.message));
      if(e.data.type==="clock"){setReady(true);if(!scrubbing.current)setTime(e.data.time);setPlaying(e.data.playing);setTerrain(e.data.terrain);}
    }
    window.addEventListener("message",receive);return ()=>window.removeEventListener("message",receive);
  },[sceneKey]);
  function seek(value:number){setTime(value);command({time:value});}
  const phase=time<29?"Ascent":time<60?"Voyage":time<69?"Convergence":time<96?"Powered descent":"Touchdown";
  const loading=landing.isLoading||layers.isLoading||metadata.isLoading||(metadata.data?.has_dem&&dem.isLoading);
  const controlStyle="rounded border border-white/20 bg-black/70 px-3 py-1.5 text-xs text-white";
  return <AppShell title="Mission Simulator" subtitle="PROJECT ODYSSEY">
    {!site ? <section className="mx-auto max-w-xl py-20">
      <h1 className="text-3xl font-semibold">Mission destination</h1>
      <p className="my-4 text-sm">{loading?"Loading analysis evidence…":!selected?"Open Mission Planner, click a candidate, then use Back to return here and launch.":"This selection requires a current landing result, image scale and spacecraft footprint."}</p>
      <Link className={controlStyle} href="/mission">Open Mission Planner</Link>
    </section> : <div ref={host} className="relative h-[78vh] min-h-[440px] w-full overflow-hidden rounded-lg border border-white/10 bg-black text-white fullscreen:h-screen fullscreen:rounded-none">
      <iframe key={sceneKey} ref={frame} title="Earth to Moon mission viewport" src="/odyssey/scene.html"
        onLoad={()=>frame.current?.contentWindow?.postMessage({odyssey:true,site,controls:{camera,quality,speed,muted}},location.origin)}
        className="absolute inset-0 h-full w-full border-0"/>
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 to-transparent p-5">
        <h1 className="text-2xl font-medium tracking-wide">{phase}</h1>
        <p className="text-xs text-white/80">Cinematic mission visualization · Illustrative, time-compressed trajectory · Unvalidated flight dynamics</p>
      </div>
      {credits&&<aside className="absolute right-4 top-16 max-w-sm rounded bg-black/90 p-4 text-xs">Spacecraft models by NASA / Michael D. Carbajal. Blue Marble imagery by NASA / Reto Stöckli. Lunar color map by NASA SVS / Ernie Wright, using LROC and LOLA data. The Apollo Lunar Module depicts the selected mission footprint. The score and engine cues are synthesized locally. <a className="underline" href="https://www.nasa.gov/nasa-brand-center/images-and-media/" target="_blank" rel="noreferrer">NASA media usage guidelines</a></aside>}
      <button aria-expanded={credits} className={"absolute right-4 top-4 "+controlStyle} onClick={()=>setCredits(!credits)}>Credits</button>
      {error&&<p role="alert" className="absolute top-24 bg-black/90 p-4">Viewport unavailable · {error}</p>}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent px-5 pb-5 pt-10">
        {!site.lonLat&&time>=60&&<p className="text-xs">Local image coordinates · Global site registration unavailable</p>}
        {time>=96&&<p className="mb-2 text-sm">Touchdown · {selected} · Pixel {site.pixel.join(", ")} · {site.theta}° · {site.gsd} m/px · {terrain}{candidate?.screening_classification==="LIMITED_MAPPED_OBSTACLE_SCREENING_ONLY"?" · Limited obstacle screening":""}{site.lonLat?" · Lon/lat "+site.lonLat.join(", ")+"°":""}</p>}
        <input aria-label="Mission timeline" type="range" min={0} max={100} step={0.05} value={time} disabled={!ready} onPointerDown={e=>{scrubbing.current=true;e.currentTarget.setPointerCapture(e.pointerId);}} onLostPointerCapture={()=>{scrubbing.current=false;}} onChange={e=>seek(+e.target.value)} className="w-full accent-sky-200"/>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button className={controlStyle} disabled={!ready||!!error} onClick={()=>command({playing:!playing,...(time>=100?{time:0}:{})})}>{!ready?"Preparing viewport…":playing?"Pause":time===0?"Launch Mission":time>=100?"Replay mission":"Resume"}</button>
          <button className={controlStyle} disabled={!ready} onClick={()=>command({time:0,playing:true})}>Replay</button>
          <select aria-label="Playback speed" className={controlStyle} value={speed} onChange={e=>{setSpeed(+e.target.value);command({speed:+e.target.value});}}>{[.5,1,2,4].map(v=><option key={v} value={v}>{v}×</option>)}</select>
          <select aria-label="Camera" className={controlStyle} value={camera} onChange={e=>{setCamera(e.target.value as Camera);command({camera:e.target.value});}}>{["Cinematic","Orbital","Spacecraft","Surface"].map(v=><option key={v}>{v}</option>)}</select>
          <select aria-label="Graphics quality" className={controlStyle} value={quality} onChange={e=>{setQuality(e.target.value as Quality);command({quality:e.target.value});}}>{["Performance","Balanced","Cinematic"].map(v=><option key={v}>{v}</option>)}</select>
          <button className={controlStyle} aria-pressed={!muted} onClick={()=>{
            setMuted(!muted);
            command({muted:!muted});
          }}>{muted?"Enable audio":"Mute audio"}</button>
          <button className={controlStyle} onClick={()=>{void (document.fullscreenElement?document.exitFullscreen():host.current?.requestFullscreen())?.catch(()=>setError("Fullscreen unavailable"));}}>Fullscreen</button>
        </div>
      </div>
    </div>}
  </AppShell>;
}
