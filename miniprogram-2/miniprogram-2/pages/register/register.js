Page({
  data: {
      // 表单数据
      username: '',
      phone: '',
      password: '',
      confirmPassword: '',
      roleIndex: -1,
      companyIndex: -1,
      showPassword: false,
      showConfirmPassword: false,
      isButtonDisabled: true,
      
      // 错误提示信息
      errors: {},
      
      // 焦点状态
      usernameFocus: false,
      phoneFocus: false,
      passwordFocus: false,
      confirmFocus: false,
      roleFocus: false,
      companyFocus: false,

      // 选项数据
      roleOptions: ['项目经理', 'EHS专员', '分包商负责人', '分包商员工'],
      companyOptions: [], // 初始化为空数组，从后端获取数据
      isLoading: false,   // 加载状态
      loadError: ''       // 加载错误信息
  },

  onLoad() {
    this.fetchCompanies();
  },


  fetchCompanies() {
    this.setData({ isLoading: true });
    
    wx.request({
      url: 'http://127.0.0.1:8000/companies/',
      method: 'GET',
      success: (res) => {
        if (res.data.code === 200 && Array.isArray(res.data.data) && res.data.data.length > 0) {
          // 保存完整的公司对象数组（含id和company_name）
          const companyList = res.data.data; 
          // 提取名称数组用于picker显示
          const companyNames = companyList.map(company => company.company_name);
          companyNames.push('其他公司'); // 保留"其他公司"选项
          
          this.setData({
            companyOptions: companyList, // 存完整对象数组（用于获取ID）
            companyNames: companyNames,  // 存名称数组（用于显示）
            isLoading: false
          });
      } else {
        // 后端返回错误（如 code 非 200，或 data 不是数组）
        this.setData({
          loadError: res.data.message || '获取公司列表失败',
          isLoading: false
        });
      }
    },
    fail: (err) => {
      console.error('获取公司列表失败:', err);
      this.setData({
        loadError: '网络错误，请稍后重试',
        isLoading: false
      });
    }
  });
},
  // 输入框焦点事件（保持原有代码不变）
  onUsernameFocus() {
      this.setData({ usernameFocus: true });
  },
  onUsernameBlur() {
      this.setData({ usernameFocus: false });
      this.validateField('username');
  },
  onPhoneFocus() {
      this.setData({ phoneFocus: true });
  },
  onPhoneBlur() {
      this.setData({ phoneFocus: false });
      this.validateField('phone');
  },
  onPasswordFocus() {
      this.setData({ passwordFocus: true });
  },
  onPasswordBlur() {
      this.setData({ passwordFocus: false });
      this.validateField('password');
      this.validateField('confirmPassword'); // 密码变化时重新验证确认密码
  },
  onConfirmFocus() {
      this.setData({ confirmFocus: true });
  },
  onConfirmBlur() {
      this.setData({ confirmFocus: false });
      this.validateField('confirmPassword');
  },
  onRoleFocus() {
      this.setData({ roleFocus: true });
  },
  onRoleBlur() {
      this.setData({ roleFocus: false });
      this.validateField('role');
  },
  onCompanyFocus() {
      this.setData({ companyFocus: true });
  },
  onCompanyBlur() {
      this.setData({ companyFocus: false });
      this.validateField('company');
  },

  // 输入事件（保持原有代码不变）
  onUsernameInput(e) {
      this.setData({ username: e.detail.value }, () => {
          this.validateField('username');
          this.checkForm();
      });
  },
  onPhoneInput(e) {
      this.setData({ phone: e.detail.value }, () => {
          this.validateField('phone');
          this.checkForm();
      });
  },
  onPasswordInput(e) {
      this.setData({ password: e.detail.value }, () => {
          this.validateField('password');
          this.validateField('confirmPassword');
          this.checkForm();
      });
  },
  onConfirmPasswordInput(e) {
      this.setData({ confirmPassword: e.detail.value }, () => {
          this.validateField('confirmPassword');
          this.checkForm();
      });
  },

  // 选择事件（保持原有代码不变）
  onRoleChange(e) {
      this.setData({ roleIndex: e.detail.value }, () => {
          this.validateField('role');
          this.checkForm();
      });
  },
  onCompanyChange(e) {
      this.setData({ companyIndex: e.detail.value }, () => {
          this.validateField('company');
          this.checkForm();
      });
  },

  // 切换密码显示（保持原有代码不变）
  togglePassword() {
      this.setData({ showPassword: !this.data.showPassword });
  },
  toggleConfirmPassword() {
      this.setData({ showConfirmPassword: !this.data.showConfirmPassword });
  },

  // 单个字段验证（保持原有代码不变）
  validateField(field) {
      const { username, phone, password, confirmPassword, roleIndex, companyIndex } = this.data;
      const errors = { ...this.data.errors };

      switch (field) {
          case 'username':
              if (!username.trim()) {
                  errors.username = '用户名不能为空';
              } else if (username.trim().length < 2) {
                  errors.username = '用户名长度不能少于2个字符';
              } else if (username.trim().length > 20) {
                  errors.username = '用户名长度不能超过20个字符';
              } else {
                  delete errors.username;
              }
              break;

          case 'phone':
              if (!phone.trim()) {
                  errors.phone = '手机号不能为空';
              } else if (!/^1[3-9]\d{9}$/.test(phone.trim())) {
                  errors.phone = '请输入有效的11位手机号';
              } else {
                  delete errors.phone;
              }
              break;

          case 'password':
              if (!password) {
                  errors.password = '密码不能为空';
              } else if (password.length < 6) {
                  errors.password = '密码长度不能少于6位';
              } else if (password.length > 20) {
                  errors.password = '密码长度不能超过20位';
              } else if (!/[a-zA-Z0-9]/.test(password)) {
                  errors.password = '密码只能包含字母和数字';
              } else {
                  delete errors.password;
              }
              break;

          case 'confirmPassword':
              if (!confirmPassword) {
                  errors.confirmPassword = '请确认密码';
              } else if (confirmPassword !== password) {
                  errors.confirmPassword = '两次输入的密码不一致';
              } else {
                  delete errors.confirmPassword;
              }
              break;

          case 'role':
              if (roleIndex === -1) {
                  errors.role = '请选择角色类型';
              } else {
                  delete errors.role;
              }
              break;

          case 'company':
              if (companyIndex === -1) {
                  errors.company = '请选择所属公司';
              } else {
                  delete errors.company;
              }
              break;
      }

      this.setData({ errors });
  },

  // 整体表单验证（保持原有代码不变）
  checkForm() {
      // 先验证所有字段
      ['username', 'phone', 'password', 'confirmPassword', 'role', 'company'].forEach(field => {
          this.validateField(field);
      });

      // 检查是否有错误
      const hasError = Object.keys(this.data.errors).length > 0;
      this.setData({ isButtonDisabled: hasError });
  },

  // 注册提交（保持原有代码不变）
  onRegister() {
      // 再次验证所有字段
      this.checkForm();
      
      if (Object.keys(this.data.errors).length > 0) {
          // 滚动到第一个错误位置
          const firstErrorField = Object.keys(this.data.errors)[0];
          wx.pageScrollTo({
              selector: `.input-group:nth-child(${this.getFieldIndex(firstErrorField)})`,
              duration: 300
          });
          return;
      }

      // 准备提交数据
      const { username, phone, password, roleIndex, companyIndex, companyOptions, companyNames } = this.data;
  
      // 获取选中的公司ID（注意："其他公司"是前端添加的，可能没有ID）
      let companyId = null;
      if (companyIndex < companyOptions.length) {
        // 选中的是后端返回的公司（有ID）
        companyId = companyOptions[companyIndex].id;
      } else {
        // 选中的是"其他公司"（可自定义一个ID，如0，需和后端协商）
        companyId = 0; 
      }
    
      const registerData = {
        username: username.trim(),
        phone: phone.trim(),
        password: password,
        role: roleIndex + 1,
        company: companyId  // 提交ID（整数），而非名称
      };
    

      // 显示加载提示
      wx.showLoading({ title: '注册中...', mask: true });

      // 发送注册请求
      wx.request({
          url: 'http://127.0.0.1:8000/register/',
          method: 'POST',
          data: registerData,
          success: (res) => {
              if (res.data.注册结果 === '成功') {
                  wx.showToast({
                      title: '注册成功',
                      icon: 'success',
                      duration: 2000,
                      success: () => {
                          setTimeout(() => {
                              wx.navigateTo({ url: '/pages/login/login' });
                          }, 2000);
                      }
                  });
              } else {
                  // 显示后端返回的错误
                  const backendErrors = res.data.errors || {};
                  this.setData({ errors: backendErrors });
                  
                  // 显示错误提示
                  wx.showToast({
                      title: res.data.message || '注册失败',
                      icon: 'none',
                      duration: 2000
                  });
              }
          },
          fail: (err) => {
              wx.showToast({ title: '网络错误，请稍后重试', icon: 'none' });
              console.error('注册请求失败:', err);
          },
          complete: () => {
              wx.hideLoading();
          }
      });
  },

  // 辅助函数：获取字段在表单中的位置（用于滚动）（保持原有代码不变）
  getFieldIndex(field) {
      const fieldOrder = ['username', 'phone', 'password', 'confirmPassword', 'role', 'company'];
      return fieldOrder.indexOf(field) + 1; // 对应wxml中的第n个input-group
  }
});