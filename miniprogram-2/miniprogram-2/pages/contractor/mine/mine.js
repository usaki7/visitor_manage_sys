// mine.js
Page({
  data: {
    userInfo: {},        // 用户信息
    roleMap: {           // 角色映射表
      1: '管理员',
      2: '普通用户',
      3: '访客'
    },
    showLogoutModal: false, // 退出确认弹窗
    loading: false,      // 加载状态
    errorMsg: ''         // 错误信息
  },

  // 页面加载时获取用户信息
  onLoad() {
    this.loadUserInfo();
  },

  // 页面显示时刷新用户信息
  onShow() {
    this.loadUserInfo();
  },

  // 从后端获取用户信息
  loadUserInfo() {
    this.setData({ loading: true, errorMsg: '' });

    // 从本地存储获取token
    const token = wx.getStorageSync('token');
    console.log('本地存储的 Token:', token);
    if (!token) {
      this.setData({ 
        loading: false,
        errorMsg: '请先登录' 
      });
      return;
    }

    // 调用后端接口获取用户信息
    wx.request({
      url: 'http://localhost:8000/user/info/', // 后端用户信息接口
      method: 'GET',
      header: {
        'Authorization': 'Bearer ' + token, 
        'Content-Type': 'application/json' 
      },
      success: (res) => {
        console.log('用户信息接口返回:', res);
        
        if (res.statusCode === 200) {
          // 成功获取用户信息，更新到页面
          this.setData({ userInfo: res.data });
          console.log('更新后的 userInfo:', this.data.userInfo);
        } else if (res.statusCode === 401) {
          // Token无效或过期，需要重新登录
          wx.removeStorageSync('token'); // 清除无效token
          this.setData({ errorMsg: '登录已过期，请重新登录' });
        } else {
          this.setData({ errorMsg: '获取信息失败，请重试' });
        }
      },
      fail: (err) => {
        console.error('获取用户信息失败:', err);
        this.setData({ errorMsg: '网络错误，无法连接服务器' });
      },
      complete: () => {
        this.setData({ loading: false });
      }
    });
  },

  // 跳转到编辑页面
  navigateToEdit() {
    wx.navigateTo({ url: '/pages/contractor/mine/edit_info' });
  },

  // 显示退出确认弹窗
  showLogoutConfirm() {
    this.setData({ showLogoutModal: true });
  },

  // 隐藏退出确认弹窗
  hideLogoutConfirm() {
    this.setData({ showLogoutModal: false });
  },

  // 阻止弹窗冒泡
  stopPropagation() {},

  // 退出登录
  logout() {
    wx.removeStorageSync('token'); // 清除token
    wx.removeStorageSync('userInfo');
    this.setData({ showLogoutModal: false });
    // 跳转到登录页
    wx.redirectTo({
      url: '/pages/login/login',  // 登录页路径
      success: () => {
        wx.showToast({ title: '已退出登录', icon: 'success' });
      },
      fail: (err) => {
        console.error('跳转登录页失败:', err);
      }
    });
  }
});