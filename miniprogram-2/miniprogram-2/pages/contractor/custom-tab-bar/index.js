Component({
  properties:{
    selected:{ type:Number, value:0 }
  },
  data:{
    tabs:[
      { text:'首页',   icon:'/images/ctb/home.png',  path:'/pages/contractor/index/index' },
      { text:'团队',   icon:'/images/ctb/team.png',  path:'/pages/contractor/team/team' },
      { text:'安全',   icon:'/images/ctb/safety.png',path:'/pages/contractor/safety/safety' },
      { text:'我的',   icon:'/images/ctb/mine.png',  path:'/pages/contractor/mine/mine' }
    ]
  },
  methods:{
    go(e){
      const { path } = e.currentTarget.dataset;
      const pages = getCurrentPages();
      if (pages.length && pages[pages.length-1].route === path.replace(/^\//,'')) return;
      wx.redirectTo({ url:path });
    }
  }
});