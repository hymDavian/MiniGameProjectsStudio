const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export class MapCamera {
    constructor() {
        this.zoom=1; this.mode='follow'; this.x=0; this.y=0; this.targetX=0; this.targetY=0;
        this.width=0; this.height=0; this.scale=1; this.map=null; this.resetPending=true;
        this.disposers=[];
    }
    connect(app) {
        this.app=app;
        this.disposers.push(app.events.on('map:reset',()=>{this.resetPending=true;this.mode='follow';}));
        this.disposers.push(app.events.on('map:zoom',()=>{
            if (!app.state.is('playing') || !this.map) return;
            this.zoom=this.zoom===1 ? 0.65 : 1;
            this.updateScale(); this.constrain();
            app.events.emit('map:changed');
        }));
        this.disposers.push(app.events.on('map:follow',()=>{
            if (!app.state.is('playing') || !this.map) return;
            const hero=app.store.get().hero;
            this.mode='follow';this.targetX=hero.x;this.targetY=hero.y;
            this.constrain();app.events.emit('map:changed');
        }));
        this.disposers.push(app.events.on('map:look',point=>{
            if (!app.state.is('playing') || !this.map || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
            this.mode='free';this.targetX=clamp(point.x,0,1)*this.map.width;this.targetY=clamp(point.y,0,1)*this.map.height;
            this.constrain();app.events.emit('map:changed');
        }));
    }
    resize(width,height) {
        this.width=width;this.height=height;
        this.updateScale();this.constrain();
    }
    updateScale() {
        const base=Math.max(this.width/1536,this.height/864,0.01);
        const cover=this.map ? Math.max(this.width/this.map.width,this.height/this.map.height) : 0;
        this.scale=Math.max(base*this.zoom,cover);
    }
    constrain() {
        if (!this.map) return;
        const halfW=this.width/(2*this.scale), halfH=this.height/(2*this.scale);
        const constrainX=value=>clamp(value,halfW,this.map.width-halfW);
        const constrainY=value=>clamp(value,halfH,this.map.height-halfH);
        this.x=constrainX(this.x);this.y=constrainY(this.y);
        this.targetX=constrainX(this.targetX);this.targetY=constrainY(this.targetY);
    }
    pan(dx,dy) {
        if (!this.map || !this.app.state.is('playing')) return;
        this.mode='free';this.targetX-=dx/this.scale;this.targetY-=dy/this.scale;
        this.constrain();this.app.events.emit('map:changed');
    }
    prepare(world,deltaMs) {
        if (!world.map) return;
        if (this.map!==world.map || this.resetPending) {
            this.map=world.map;
            this.zoom=world.map.camera.zoom;this.mode=world.map.camera.mode==='follow-player'?'follow':'free';
            this.updateScale();
            this.x=this.targetX=world.hero.x;this.y=this.targetY=world.hero.y;
            this.constrain();this.resetPending=false;
        }
        if (this.mode==='follow') {
            const halfDeadW=(this.map.camera.deadZoneWidth||0)*this.width/(2*this.scale);
            const halfDeadH=(this.map.camera.deadZoneHeight||0)*this.height/(2*this.scale);
            if (world.hero.x < this.targetX-halfDeadW) this.targetX=world.hero.x+halfDeadW;
            if (world.hero.x > this.targetX+halfDeadW) this.targetX=world.hero.x-halfDeadW;
            if (world.hero.y < this.targetY-halfDeadH) this.targetY=world.hero.y+halfDeadH;
            if (world.hero.y > this.targetY+halfDeadH) this.targetY=world.hero.y-halfDeadH;
        }
        this.constrain();
        const smoothing=clamp(this.map.camera.followSmoothing,0.01,1);
        const alpha=1-Math.pow(1-smoothing,Math.min(deltaMs,100)/(1000/60));
        this.x+=(this.targetX-this.x)*alpha;this.y+=(this.targetY-this.y)*alpha;
        this.constrain();
    }
    screenToWorld(x,y) { return {x:this.x+(x-this.width/2)/this.scale,y:this.y+(y-this.height/2)/this.scale}; }
    snapshot() {
        const halfW=this.width/(2*this.scale),halfH=this.height/(2*this.scale);
        return {mode:this.mode,zoom:this.zoom,x:this.x,y:this.y,scale:this.scale,width:this.width,height:this.height,bounds:{left:this.x-halfW,top:this.y-halfH,right:this.x+halfW,bottom:this.y+halfH},mapWidth:this.map?this.map.width:0,mapHeight:this.map?this.map.height:0};
    }
    destroy() { this.disposers.splice(0).forEach(dispose=>dispose()); }
}
