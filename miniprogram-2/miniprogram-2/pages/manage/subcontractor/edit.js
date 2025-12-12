Page({
  data: {
    formData: {
      username: '',
      phone: '',
      email: '',
      avatar: '',
      role: 3, // 默认角色：负责人
      company: null
    },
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
    showAvatarModal: false,
    subcontractorId: null, // 分包商ID（关键参数，必须初始化）
    isLoading: false,
    errorMsg: ''
  },
  onLoad(options) {
    // 解析分包商ID
    if (options.id) {
      this.setData({ subcontractorId: options.id });
    }

    // 解析传递的完整数据
    if (options.data) {
      try {
        const data = JSON.parse(decodeURIComponent(options.data));
        this.setData({
          subcontractorId: data.id,
          formData: {
            username: data.username || '',
            phone: data.phone || '',
            email: data.email || '',
            avatar: data.avatar || '',
            role: data.role || 3,
            company: data.company || null
          }
        });
      } catch (err) {
        console.error('解析数据失败', err);
        this.loadSubcontractorInfo();
      }
    } else {
      this.loadSubcontractorInfo();
    }
  },

  // 加载分包商信息
  loadSubcontractorInfo() {
    const { subcontractorId } = this.data;
    if (!subcontractorId) {
      this.showError('数据异常');
      return;
    }

    this.setData({ isLoading: true });
    const token = wx.getStorageSync('token');

    wx.request({
      url: `http://localhost:8000/subcontractors/${subcontractorId}/`,
      method: 'GET',
      header: { 'Authorization': 'Bearer ' + token },
      success: (res) => {
        if (res.data.code === 200) {
          const data = res.data.data;
          this.setData({
            formData: {
              username: data.username || '',
              phone: data.phone || '',
              email: data.email || '',
              avatar: data.avatar || '',
              role: data.role || 3,
              company: data.company || null
            }
          });
        } else {
          this.showError('加载失败');
        }
      },
      fail: () => {
        this.showError('网络错误');
      },
      complete: () => {
        this.setData({ isLoading: false });
      }
    });
  },

  // 输入框变化
  handleInput(e) {
    const { field } = e.currentTarget.dataset;
    this.setData({ [`formData.${field}`]: e.detail.value.trim() });
  },

  // 设置角色
  setRole(e) {
    this.setData({ 'formData.role': parseInt(e.detail.value) });
  },

  // 显示头像弹窗
  showAvatarModal() {
    this.setData({ showAvatarModal: true });
  },

  // 隐藏头像弹窗
  hideAvatarModal() {
    this.setData({ showAvatarModal: false });
  },

  // 选择头像
  selectAvatar(e) {
    const { index } = e.currentTarget.dataset;
    this.setData({ 'formData.avatar': this.data.defaultAvatars[index] });
  },

  // 确认选择头像
  confirmAvatarSelect() {
    if (this.data.formData.avatar) {
      this.hideAvatarModal();
    } else {
      this.showError('请选择头像');
    }
  },

  // 显示重置密码确认
  resetPassword() {
    this.setData({ showConfirm: true });
  },

  // 隐藏确认弹窗
  hideConfirm() {
    this.setData({ showConfirm: false });
  },

  // 确认重置密码
  confirmReset() {
    const { subcontractorId } = this.data;
    if (!subcontractorId) {
      this.showError('数据异常');
      return;
    }

    this.setData({ isLoading: true, showConfirm: false });
    const token = wx.getStorageSync('token');

    wx.request({
      url: `http://localhost:8000/subcontractors/${subcontractorId}/manage/`,
      method: 'PATCH',
      header: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      data: { action: 'reset_password' },
      success: (res) => {
        if (res.data.code === 200) {
          this.showSuccess('密码已重置为123456');
        } else {
          this.showError(res.data.msg || '重置失败');
        }
      },
      fail: () => {
        this.showError('网络错误');
      },
      complete: () => {
        this.setData({ isLoading: false });
      }
    });
  },

  // 保存修改
  saveChanges() {
    const { subcontractorId, formData } = this.data;
    if (!subcontractorId) {
      this.showError('数据异常');
      return;
    }

    // 验证
    if (!formData.username.trim()) {
      return this.showError('用户名不能为空');
    }
    if (formData.phone && !/^1[3-9]\d{9}$/.test(formData.phone)) {
      return this.showError('手机号格式错误');
    }
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      return this.showError('邮箱格式错误');
    }

    this.setData({ isLoading: true });
    const token = wx.getStorageSync('token');

    wx.request({
      url: `http://localhost:8000/subcontractors/${subcontractorId}/manage/`,
      method: 'PATCH',
      header: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      data: {
        action: 'update_info',
        username: formData.username.trim(),
        phone: formData.phone || '',
        email: formData.email || '',
        avatar: formData.avatar || '',
        role: formData.role
      },
      success: (res) => {
        if (res.data.code === 200) {
          this.showSuccess('修改成功');
          setTimeout(() => wx.navigateBack(), 1500);
        } else {
          this.showError(res.data.msg || '修改失败');
        }
      },
      fail: () => {
        this.showError('网络错误');
      },
      complete: () => {
        this.setData({ isLoading: false });
      }
    });
  },

  // 显示错误
  showError(msg) {
    this.setData({ errorMsg: msg });
    setTimeout(() => this.setData({ errorMsg: '' }), 3000);
  },

  // 显示成功
  showSuccess(msg) {
    this.setData({ showSuccess: true, successMsg: msg });
    setTimeout(() => this.setData({ showSuccess: false, successMsg: '' }), 3000);
  },

  // 阻止冒泡
  stopPropagation() {},

  // 返回
  navigateBack() {
    wx.navigateBack();
  }
});