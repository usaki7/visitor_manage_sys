Page({
  data: {
    userInfo: {},        // 原始用户信息
    tempUserInfo: {},    // 临时编辑的用户信息
    
    // 预设头像列表（替换为你的实际头像路径）
    defaultAvatars: [
      '/images/avatars/avatar1.jpg',
      '/images/avatars/avatar2.jpg',
      '/images/avatars/avatar3.jpg',
      '/images/avatars/avatar4.jpg',
      '/images/avatars/avatar5.jpg',
      '/images/avatars/avatar6.jpg',
      '/images/avatars/avatar7.jpg',
      '/images/avatars/avatar8.jpg',
      '/images/avatars/avatar9.jpg'
    ],
    showAvatarModal: false, // 头像弹窗开关

    // 密码相关
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
    passwordTip: ''
  },

  onLoad() {
    const userInfo = wx.getStorageSync('userInfo') || {};
    console.log('用户信息:', userInfo); // 调试：检查原始数据是否有头像
    
    // 关键：使用深拷贝（适用于简单对象，无函数/Date等特殊类型）
    this.setData({
      userInfo: userInfo,
      tempUserInfo: JSON.parse(JSON.stringify(userInfo)) // 深拷贝
    });
    
    console.log('临时信息:', this.data.tempUserInfo); 
  },

  // 打开头像选择弹窗
  openAvatarSelector() {
    this.setData({ showAvatarModal: true });
  },

  // 选择头像
  selectAvatar(e) {
    const avatarPath = e.currentTarget.dataset.path;
    this.setData({
      [`tempUserInfo.avatar`]: avatarPath,
      showAvatarModal: false // 选中后关闭弹窗
    });
  },

  // 关闭弹窗
  closeAvatarModal() {
    this.setData({ showAvatarModal: false });
  },

  // 阻止弹窗内部点击事件冒泡到遮罩层
  stopPropagation() {},

  // 基本信息输入变化
  onInputChange(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({
      [`tempUserInfo.${field}`]: e.detail.value
    });
  },

  // 密码输入变化
  onPasswordChange(e) {
    const type = e.currentTarget.dataset.type;
    this.setData({
      [`${type}Password`]: e.detail.value
    });
    this.validatePassword();
  },

  // 密码验证
  validatePassword() {
    const { oldPassword, newPassword, confirmPassword } = this.data;
    let tip = '';

    if (oldPassword || newPassword || confirmPassword) {
      if (!oldPassword) tip = '请输入原密码';
      else if (newPassword && (newPassword.length < 6 || newPassword.length > 20)) tip = '新密码长度必须为6-20位';
      else if (newPassword && confirmPassword && newPassword !== confirmPassword) tip = '两次输入的密码不一致';
    }

    this.setData({ passwordTip: tip });
    return !tip;
  },

  // 保存所有修改
  saveAllChanges() {
    // 验证基本信息
    if (!this.data.tempUserInfo.username?.trim()) {
      wx.showToast({ title: '请输入用户名', icon: 'none' });
      return;
    }

    // 验证手机号
    const phone = this.data.tempUserInfo.phone;
    if (phone && !/^1[3-9]\d{9}$/.test(phone)) {
      wx.showToast({ title: '请输入有效的手机号', icon: 'none' });
      return;
    }

    // 验证邮箱
    const email = this.data.tempUserInfo.email;
    if (email && !/^[\w-]+(\.[\w-]+)*@[\w-]+(\.[\w-]+)+$/.test(email)) {
      wx.showToast({ title: '请输入有效的邮箱', icon: 'none' });
      return;
    }

    // 验证密码
    if (this.data.oldPassword || this.data.newPassword || this.data.confirmPassword) {
      if (!this.validatePassword()) return;
    }

    // 显示加载状态
    wx.showLoading({ title: '保存中...', mask: true });

    // 提交数据
    this.saveMainInfo();
  },

  // 保存信息到后端
  saveMainInfo() {
    const token = wx.getStorageSync('token');
    const { tempUserInfo, oldPassword, newPassword } = this.data;

    const submitData = {
      username: tempUserInfo.username,
      phone: tempUserInfo.phone || '',
      email: tempUserInfo.email || '',
      ...(tempUserInfo.avatar && { avatar: tempUserInfo.avatar }),
      ...(oldPassword && { old_password: oldPassword }),
      ...(newPassword && { new_password: newPassword })
    };

    wx.request({
      url: 'http://localhost:8000/user/update_all/',
      method: 'POST',
      header: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      data: JSON.stringify(submitData),
      success: (res) => {
        if (res.data.code === 200) {
          wx.showToast({ title: '修改成功', icon: 'success' });
          wx.setStorageSync('userInfo', tempUserInfo);
          
          if (newPassword) {
            setTimeout(() => {
              wx.removeStorageSync('token');
              wx.redirectTo({ url: '/pages/login/login' });
            }, 1500);
          } else {
            setTimeout(() => wx.navigateBack(), 1500);
          }
        } else {
          wx.showToast({ title: res.data.message || '保存失败', icon: 'none' });
        }
      },
      fail: () => wx.showToast({ title: '网络错误', icon: 'none' }),
      complete: () => wx.hideLoading()
    });
  },

  // 返回上一页
  navigateBack() {
    wx.navigateBack();
  }
});