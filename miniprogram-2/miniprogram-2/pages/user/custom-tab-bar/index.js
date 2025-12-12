Component({
  properties:{
    selected:{ type:Number, value:0 }
  },
  data:{
    tabs:[
      { text:'首页',   icon:'/images/ctb/home.png',  path:'/pages/user/index/index' },
      { text:'安全',   icon:'/images/ctb/safety.png',path:'/pages/user/history/history '},
      { text:'我的',   icon:'/images/ctb/mine.png',  path:'/pages/user/mine/mine' }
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