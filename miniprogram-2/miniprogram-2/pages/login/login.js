import { routeByRole } from '../../utils/route';

Page({
  /**
   * 页面初始数据
   * - 保留原有输入绑定、状态控制字段
   */
  data: {
    username: '',          // 用户名输入值
    password: '',          // 密码输入值
    rememberMe: false,     // 是否记住用户名
    showPassword: false,   // 是否显示明文密码
    isFormValid: false,    // 表单是否有效（用户名+密码都不为空）
    usernameFocus: true,   // 用户名输入框焦点状态
    passwordFocus: false   // 密码输入框焦点状态
  },

  /**
   * 输入框焦点事件：控制输入框样式/状态
   */
  onUsernameFocus() {
    this.setData({ usernameFocus: true });
  },
  onUsernameBlur() {
    this.setData({ usernameFocus: false });
    this.checkForm(); // 失焦时校验表单
  },
  onPasswordFocus() {
    this.setData({ passwordFocus: true });
  },
  onPasswordBlur() {
    this.setData({ passwordFocus: false });
    this.checkForm(); // 失焦时校验表单
  },

  /**
   * 输入内容变化事件：实时更新数据并校验表单
   */
  onUsername(e) {
    this.setData({ username: e.detail.value }, this.checkForm);
  },
  onPassword(e) {
    this.setData({ password: e.detail.value }, this.checkForm);
  },

  /**
   * 密码显示/隐藏切换
   */
  togglePassword() {
    this.setData({ showPassword: !this.data.showPassword });
  },

  /**
   * 记住用户名复选框变化
   */
  onRememberChange(e) {
    // 复选框选中时，detail.value为数组；未选中为空数组
    this.setData({ rememberMe: e.detail.value.length > 0 });
  },

  /**
   * 表单校验：判断用户名和密码是否都不为空
   */
  checkForm() {
    const { username, password } = this.data;
    this.setData({
      isFormValid: username.trim().length > 0 && password.length > 0
    });
  },

  /**
   * 核心登录逻辑：请求后端接口，按角色分流
   * - 适配普通用户role=4，需后端返回user_info.role=4
   */
  onLogin() {
    const { username, password, rememberMe } = this.data;

    // 前端预校验：避免空提交
    if (!username.trim() || !password) {
      wx.showToast({ title: '请输入用户名和密码', icon: 'none' });
      return;
    }

    // 显示登录中loading，防止重复点击
    wx.showLoading({ title: '登录中...', mask: true });

    // 调用后端登录接口
    wx.request({
      url: 'http://127.0.0.1:8000/login/', // 保持用户原有接口地址
      method: 'POST',
      data: { username, password }, // 按后端要求传递参数
      success: (res) => {
        // 后端返回“登录结果=成功”时处理
        if (res.data.登录结果 === '成功') {
          const { tokens, user_info: userInfo } = res.data;
          const userRole = userInfo.role; // 关键：获取用户角色（1=管理员，3=承包商，4=普通用户）
          console.log(userRole)

          // 1. 本地存储关键信息（token、用户信息、角色）
          wx.setStorageSync('token', tokens.access);         // 访问token
          wx.setStorageSync('refreshToken', tokens.refresh); // 刷新token
          wx.setStorageSync('userInfo', userInfo);           // 完整用户信息
          wx.setStorageSync('role', userRole);              // 存储用户角色（含role=4）
          getApp().globalData.role = userRole;              // 全局变量同步角色，供其他页面使用

          // 2. 处理“记住用户名”逻辑
          if (!rememberMe) {
            wx.setStorageSync('sessionOnly', true); // 标记“仅本次会话有效”
          }

          // 3. 显示登录成功提示
          wx.showToast({ title: '登录成功', icon: 'success', duration: 1000 });

          // 4. 延迟0.8秒跳转：等待提示框显示完成，提升体验
          console.log('当前用户角色：', userRole); // 调试用：确认角色是否为4
          setTimeout(() => {
            routeByRole(userRole); // 调用角色分流函数（需确保route.js支持role=4）
          }, 800);

        } else {
          // 登录失败：显示后端返回的错误信息
          const errorMsg = res.data.错误信息 || res.data.登录结果 || '登录失败，请重试';
          wx.showToast({ title: errorMsg, icon: 'none' });
        }
      },
      fail: (err) => {
        // 网络错误处理
        wx.showToast({ title: '网络错误，请检查连接', icon: 'none' });
        console.error('登录请求失败详情：', err); // 调试用：打印错误日志
      },
      complete: () => {
        // 无论成功/失败，都关闭loading
        wx.hideLoading();
      }
    });
  },

  /**
   * 微信一键登录（占位功能，用户原有逻辑保留）
   */
  onWechatLogin() {
    wx.showModal({
      title: '微信快捷登录',
      content: '该功能暂未开放，敬请期待',
      showCancel: false,
      confirmText: '我知道了'
    });
  },

  /**
   * 页面加载：读取“记住的用户名”
   */
  onLoad() {
    const storedUser = wx.getStorageSync('rememberedUser');
    if (storedUser && storedUser.username) {
      // 回显记住的用户名
      this.setData({
        username: storedUser.username,
        rememberMe: true
      });
    }
  },

  /**
   * 页面卸载：保存/清除“记住的用户名”
   */
  onUnload() {
    const { username, rememberMe } = this.data;
    if (rememberMe && username.trim()) {
      // 保存用户名到本地
      wx.setStorageSync('rememberedUser', { username });
    } else {
      // 清除已保存的用户名
      wx.removeStorageSync('rememberedUser');
    }
  }
});