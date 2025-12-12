Page({
  data: {
    // 表单数据
    formData: {
      username: '',
      password: '',
      phone: '',
      email: '',
      company: '',    // 选中的公司ID
      role: 3            // 默认角色：分包商负责人
    },
    // 公司列表（从接口获取）
    companyList: [],
    selectedCompanyIndex: null,
    // 角色列表
    roleList: [
      { id: 3, name: '分包商负责人' },
      { id: 4, name: '分包商员工' }
    ],
    selectedRoleIndex: 0,  // 默认选中"分包商负责人"
    // 交互状态
    showPassword: false,   // 是否显示密码
    loading: false         // 提交加载状态
  },

  onLoad() {
    this.loadCompanyList();  // 加载公司列表
  },

  // 加载公司列表（从后端接口获取）
  loadCompanyList() {
    wx.showLoading({ title: '加载公司列表...' });
    wx.request({
      url: 'http://localhost:8000/companies/',  // 公司列表接口
      method: 'GET',
      header: {
        'Authorization': 'Bearer ' + wx.getStorageSync('token')
      },
      success: (res) => {
        this.setData({
          companyList: res.data.data || []
        });
      },
      fail: () => {
        wx.showToast({ title: '公司列表加载失败', icon: 'none' });
      },
      complete: () => {
        wx.hideLoading();
      }
    });
  },

  // 输入框变化
  onInputChange(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({
      [`formData.${field}`]: e.detail.value
    });
  },

  // 切换密码显示状态
  togglePassword() {
    this.setData({
      showPassword: !this.showPassword
    });
  },

  // 选择公司变化
  onCompanyChange(e) {
    const index = e.detail.value;
    const selectedCompany = this.data.companyList[index];
    if (!this.data.companyList || !this.data.companyList[index]) {
      console.error('公司列表为空或索引无效:', index);
      return;
    }
    this.setData({
      selectedCompanyIndex: index,
      'formData.company': selectedCompany.id,  
    });
  },

  // 选择角色变化
  onRoleChange(e) {
    const index = e.detail.value;
    this.setData({
      selectedRoleIndex: index,
      [`formData.role`]: this.data.roleList[index].id
    });
  },

  // 表单提交
  onSubmit(e) {
    const { username, password, phone, company, role } = this.data.formData;
    
    // 表单验证
    if (!username.trim()) {
      return wx.showToast({ title: '请输入用户名', icon: 'none' });
    }
    if (!password || password.length < 6) {
      return wx.showToast({ title: '请设置6位以上密码', icon: 'none' });
    }
    if (!phone || phone.length !== 11) {
      return wx.showToast({ title: '请输入11位手机号', icon: 'none' });
    }
    if (company === '') {
      return wx.showToast({ title: '请选择所属公司', icon: 'none' });
    }

    // 提交数据
    this.setData({ loading: true });
    wx.request({
      url: 'http://localhost:8000/subcontractors/',
      method: 'POST',
      header: {
        'Authorization': 'Bearer ' + wx.getStorageSync('token'),
        'Content-Type': 'application/json'
      },
      data: {
        username,
        password,
        phone,
        email: this.data.formData.email || '',
        role,
        company // 关联公司ID
      },
      success: (res) => {
        if (res.statusCode === 200) {
          wx.showModal({
            title: '创建成功',
            content: `分包商账号已创建！\n用户名：${username}\n角色：${this.data.roleList[this.data.selectedRoleIndex].name}`,
            showCancel: false,
            success: () => {
              wx.navigateBack();
            }
          });
        } else {
          wx.showToast({ title: res.data.msg || '创建失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.showToast({ title: '网络异常，请重试', icon: 'none' });
      },
      complete: () => {
        this.setData({ loading: false });
      }
    });
  },

  // 取消返回
  onCancel() {
    wx.navigateBack();
  }
});