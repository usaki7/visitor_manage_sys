// app.js
App({
  
  onLaunch() {
    // 展示本地存储能力
    const logs = wx.getStorageSync('logs') || []
    logs.unshift(Date.now())
    wx.setStorageSync('logs', logs)

    // 登录
    wx.login({
      success: res => {
        // 发送 res.code 到后台换取 openId, sessionKey, unionId
      }
    })
  },

  globalData: {
    userInfo: null,
    hideTimer: null,        // 添加这个
    isSelectingFile: false  // 添加这个
  },

  onHide() {
    console.log('小程序进入后台');
    
    // 如果正在选择文件，不清除token
    if (this.globalData && this.globalData.isSelectingFile) {
      console.log('正在选择文件，跳过token清除');
      return;
    }
    
    // 如果是会话模式，延迟清除Token（给用户一些缓冲时间）
    if (wx.getStorageSync('sessionOnly')) {
      // 清除之前的定时器
      if (this.globalData.hideTimer) {  // 修正：globalData 不是 globaldata
        clearTimeout(this.globalData.hideTimer);
      }
      
      // 设置延迟清除（比如30秒后清除）
      this.globalData.hideTimer = setTimeout(() => {  // 修正：globalData 不是 globaldata
        // 再次检查是否还在后台且仍是会话模式
        if (wx.getStorageSync('sessionOnly')) {
          wx.removeStorageSync('token');
          wx.removeStorageSync('refreshToken');
          wx.removeStorageSync('sessionOnly');
          console.log('会话模式：小程序后台运行超时，清除Token');
        }
      }, 30000); // 30秒延迟
    }
  },

  onShow() {
    console.log('小程序回到前台');
    
    // 清除延迟清除的定时器
    if (this.globalData.hideTimer) {  // 修正：globalData 不是 globaldata
      clearTimeout(this.globalData.hideTimer);
      this.globalData.hideTimer = null;
      console.log('小程序回到前台，取消token清除');
    }
    
    // 重置文件选择状态
    if (this.globalData) {
      this.globalData.isSelectingFile = false;
    }
  }
})