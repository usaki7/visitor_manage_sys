// pages/contractor/team/add-staff.js
Page({
  data: {
    // 页面基础数据
    projectId: null,
    projectName: '',
    
    // 表单数据
    formData: {
      username: '',
      realName: '',
      phone: '',
      email: '',
      password: '',
      confirmPassword: '',
      systemRole: '',
      projectRole: '',
      remarks: ''
    },
    
    // 表单验证错误
    formErrors: {},
    
    // 角色选项
    systemRoles: [],
    projectRoles: [
      { value: '普通员工', label: '普通员工' },
      { value: '安全员', label: '安全员' },
      { value: '技术员', label: '技术员' },
      { value: '质检员', label: '质检员' },
      { value: '班组长', label: '班组长' },
      { value: '电工', label: '电工' },
      { value: '焊工', label: '焊工' },
      { value: '机械操作员', label: '机械操作员' },
      { value: '测量员', label: '测量员' }
    ],
    
    // 选择器索引
    systemRoleIndex: 0,
    projectRoleIndex: 0,
    
    // 界面状态
    showPassword: false,
    showConfirmPassword: false,
    isSubmitting: false,
    
    // 模态框状态
    showResultModal: false,
    resultType: 'success', // 'success' | 'fail'
    resultMessage: '',
    resultDetails: null,
    
    // 当前用户信息
    currentUser: null
  },

  // 页面加载
  onLoad(options) {
    console.log('页面加载参数:', options);
    
    // 获取项目信息
    if (options.projectId && options.projectName) {
      this.setData({
        projectId: options.projectId,
        projectName: decodeURIComponent(options.projectName)
      });
    } else {
      wx.showToast({
        title: '缺少项目信息',
        icon: 'none'
      });
      setTimeout(() => {
        wx.navigateBack();
      }, 1500);
      return;
    }
    
    // 获取当前用户信息
    this.getCurrentUserInfo();
    
    // 初始化表单
    this.initForm();
  },

  // 获取当前用户信息
  getCurrentUserInfo() {
    const userInfo = wx.getStorageSync('userInfo');
    if (userInfo) {
      this.setData({
        currentUser: userInfo
      });
      
      // 根据用户角色设置可创建的系统角色
      this.setAvailableSystemRoles(userInfo.role);
    } else {
      wx.showToast({
        title: '请先登录',
        icon: 'none'
      });
      setTimeout(() => {
        wx.navigateBack();
      }, 1500);
    }
  },

  // 设置可用的系统角色
  setAvailableSystemRoles(userRole) {
    let availableRoles = [];
    
    // 根据当前用户角色确定可创建的角色
    const rolePermissions = {
      1: [ // 项目经理可以创建
        { value: 2, label: 'EHS专员' },
        { value: 3, label: '分包商负责人' },
        { value: 4, label: '分包商员工' }
      ],
      2: [ // EHS专员可以创建
        { value: 3, label: '分包商负责人' },
        { value: 4, label: '分包商员工' }
      ],
      3: [ // 分包商负责人可以创建
        { value: 4, label: '分包商员工' }
      ],
      4: [] // 分包商员工不能创建其他用户
    };
    
    availableRoles = rolePermissions[userRole] || [];
    
    this.setData({
      systemRoles: availableRoles,
      systemRoleIndex: 0
    });
    
    // 如果没有可创建的角色，显示提示
    if (availableRoles.length === 0) {
      wx.showModal({
        title: '权限不足',
        content: '您没有权限创建新用户',
        showCancel: false,
        success: () => {
          wx.navigateBack();
        }
      });
    }
  },

  // 初始化表单
  initForm() {
    // 设置默认的项目角色
    if (this.data.projectRoles.length > 0) {
      this.setData({
        'formData.projectRole': this.data.projectRoles[0].value
      });
    }
    
    // 设置默认的系统角色
    if (this.data.systemRoles.length > 0) {
      this.setData({
        'formData.systemRole': this.data.systemRoles[0].value
      });
    }
  },

  // 返回上一页
  goBack() {
    // 检查是否有未保存的数据
    if (this.hasUnsavedData()) {
      wx.showModal({
        title: '确认离开',
        content: '当前有未保存的数据，确定要离开吗？',
        success: (res) => {
          if (res.confirm) {
            wx.navigateBack();
          }
        }
      });
    } else {
      wx.navigateBack();
    }
  },

  // 检查是否有未保存的数据
  hasUnsavedData() {
    const { formData } = this.data;
    return formData.username || formData.realName || formData.phone || 
           formData.email || formData.password || formData.remarks;
  },

  // 输入框变化处理
  onInputChange(e) {
    const field = e.currentTarget.dataset.field;
    const value = e.detail.value;
    
    // 更新表单数据
    this.setData({
      [`formData.${field}`]: value
    });
    
    // 清除该字段的错误提示
    if (this.data.formErrors[field]) {
      this.setData({
        [`formErrors.${field}`]: ''
      });
    }
    
    console.log(`${field} 更新为:`, value);
  },

  // 系统角色选择
  onSystemRoleChange(e) {
    const index = parseInt(e.detail.value);
    const selectedRole = this.data.systemRoles[index];
    
    this.setData({
      systemRoleIndex: index,
      'formData.systemRole': selectedRole.value
    });
    
    console.log('选择的系统角色:', selectedRole);
  },

  // 项目角色选择
  onProjectRoleChange(e) {
    const index = parseInt(e.detail.value);
    const selectedRole = this.data.projectRoles[index];
    
    this.setData({
      projectRoleIndex: index,
      'formData.projectRole': selectedRole.value
    });
    
    console.log('选择的项目角色:', selectedRole);
  },

  // 切换密码显示状态
  togglePasswordVisibility(e) {
    const type = e.currentTarget.dataset.type;
    
    if (type === 'password') {
      this.setData({
        showPassword: !this.data.showPassword
      });
    } else if (type === 'confirm') {
      this.setData({
        showConfirmPassword: !this.data.showConfirmPassword
      });
    }
  },

  // 重置表单
  resetForm() {
    wx.showModal({
      title: '确认重置',
      content: '确定要重置表单吗？所有输入的数据将被清空。',
      success: (res) => {
        if (res.confirm) {
          this.setData({
            formData: {
              username: '',
              realName: '',
              phone: '',
              email: '',
              password: '',
              confirmPassword: '',
              systemRole: this.data.systemRoles[0]?.value || '',
              projectRole: this.data.projectRoles[0]?.value || '',
              remarks: ''
            },
            formErrors: {},
            systemRoleIndex: 0,
            projectRoleIndex: 0,
            showPassword: false,
            showConfirmPassword: false
          });
          
          wx.showToast({
            title: '表单已重置',
            icon: 'success'
          });
        }
      }
    });
  },

  // 表单验证
  validateForm() {
    const { formData } = this.data;
    const errors = {};

    // 验证用户名
    if (!formData.username.trim()) {
      errors.username = '请输入用户名';
    } else if (!/^[a-zA-Z0-9_]{3,20}$/.test(formData.username.trim())) {
      errors.username = '用户名只能包含字母、数字和下划线，长度3-20位';
    }

    // 验证真实姓名
    if (!formData.realName.trim()) {
      errors.realName = '请输入真实姓名';
    } else if (formData.realName.trim().length < 2) {
      errors.realName = '真实姓名至少2个字符';
    }

    // 验证手机号
    if (!formData.phone.trim()) {
      errors.phone = '请输入手机号';
    } else if (!/^1[3-9]\d{9}$/.test(formData.phone.trim())) {
      errors.phone = '请输入正确的手机号格式';
    }

    // 验证邮箱（可选）
    if (formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = '请输入正确的邮箱格式';
    }

    // 验证密码
    if (!formData.password) {
      errors.password = '请输入密码';
    } else if (formData.password.length < 6) {
      errors.password = '密码长度不能少于6位';
    }

    // 验证确认密码
    if (!formData.confirmPassword) {
      errors.confirmPassword = '请确认密码';
    } else if (formData.password !== formData.confirmPassword) {
      errors.confirmPassword = '两次输入的密码不一致';
    }

    // 验证系统角色
    if (!formData.systemRole) {
      errors.systemRole = '请选择系统角色';
    }

    // 验证项目角色
    if (!formData.projectRole) {
      errors.projectRole = '请选择项目角色';
    }

    // 更新错误状态
    this.setData({
      formErrors: errors
    });

    return Object.keys(errors).length === 0;
  },

  // 提交表单
  submitForm() {
    console.log('开始提交表单');
    
    // 表单验证
    if (!this.validateForm()) {
      wx.showToast({
        title: '请检查表单信息',
        icon: 'none'
      });
      return;
    }

    // 显示确认对话框
    wx.showModal({
      title: '确认创建',
      content: `确定要创建用户"${this.data.formData.realName}"吗？`,
      success: (res) => {
        if (res.confirm) {
          this.createUser();
        }
      }
    });
  },

  // 🆕 创建用户 - 复用批量创建接口
  createUser() {
    console.log('开始创建用户...');
    
    this.setData({ isSubmitting: true });
    
    const token = wx.getStorageSync('token');
    
    if (!token) {
      wx.showToast({
        title: '请先登录',
        icon: 'none'
      });
      this.setData({ isSubmitting: false });
      return;
    }

    // 🔄 构建Excel格式的数据（模拟单行Excel数据）
    const userData = {
      username: this.data.formData.username.trim(),
      password: this.data.formData.password,
      phone: this.data.formData.phone.trim(),
      role: this.data.formData.systemRole,
      email: this.data.formData.email.trim() || '',
      project_role: this.data.formData.projectRole
    };

    // 🆕 创建一个临时的Excel文件内容（CSV格式）
    const csvContent = this.createCSVContent(userData);
    
    // 🆕 将CSV内容转换为文件并上传
    this.uploadUserData(csvContent, token);
  },

  // 🆕 创建CSV内容
  createCSVContent(userData) {
    // CSV头部
    const headers = ['username', 'password', 'phone', 'role', 'email', 'project_role'];
    
    // CSV数据行
    const dataRow = [
      userData.username,
      userData.password,
      userData.phone,
      userData.role,
      userData.email || '',
      userData.project_role
    ];
    
    // 处理包含逗号的字段，用双引号包围
    const processedDataRow = dataRow.map(field => {
      const fieldStr = String(field);
      if (fieldStr.includes(',') || fieldStr.includes('"') || fieldStr.includes('\n')) {
        return `"${fieldStr.replace(/"/g, '""')}"`;
      }
      return fieldStr;
    });
    
    // 组合成CSV格式
    const csvContent = headers.join(',') + '\n' + processedDataRow.join(',');
    
    console.log('生成的CSV内容:', csvContent);
    return csvContent;
  },

  // 🆕 上传用户数据到批量创建接口
  uploadUserData(csvContent, token) {
    const fs = wx.getFileSystemManager();
    const tempFilePath = `${wx.env.USER_DATA_PATH}/temp_user_${Date.now()}.csv`;
    
    try {
      // 写入临时文件
      fs.writeFileSync(tempFilePath, csvContent, 'utf8');
      
      console.log('临时文件创建成功:', tempFilePath);
      
      // 🔄 使用现有的批量创建接口
      wx.uploadFile({
        url: 'http://localhost:8000/api/users/batch-import/',
        filePath: tempFilePath,
        name: 'file',
        header: {
          'Authorization': 'Bearer ' + token
        },
        formData: {
          company_id: this.data.currentUser.company ? this.data.currentUser.company.id : '',
          project_id: this.data.projectId,
          project_role: this.data.formData.projectRole
        },
        success: (res) => {
          console.log('批量创建响应:', res);
          this.handleBatchCreateResponse(res);
        },
        fail: (err) => {
          console.error('上传请求失败:', err);
          this.showResultModal('fail', '网络错误', {
            error: '网络连接失败，请检查网络后重试',
            details: err.errMsg || '未知网络错误'
          });
        },
        complete: () => {
          // 清理临时文件
          try {
            fs.unlinkSync(tempFilePath);
            console.log('临时文件已清理');
          } catch (e) {
            console.warn('清理临时文件失败:', e);
          }
          
          this.setData({ isSubmitting: false });
        }
      });
      
    } catch (error) {
      console.error('创建临时文件失败:', error);
      this.setData({ isSubmitting: false });
      this.showResultModal('fail', '文件处理错误', {
        error: '创建临时文件失败',
        details: error.message
      });
    }
  },

  // 🆕 处理批量创建响应（适配单个用户创建）
  handleBatchCreateResponse(res) {
    console.log('处理批量创建响应，状态码:', res.statusCode);
    
    let response;
    try {
      response = JSON.parse(res.data);
      console.log('解析后的响应:', response);
    } catch (e) {
      console.error('解析响应失败:', e);
      this.showResultModal('fail', '响应解析错误', {
        error: '服务器响应格式错误',
        details: e.message
      });
      return;
    }
    
    if (res.statusCode === 200 && response.code === 200) {
      // 🎉 创建成功
      if (response.success_count > 0) {
        const projectInfo = response.project_info || {};
        const createdUser = response.created_users && response.created_users[0];
        
        this.showResultModal('success', '用户创建成功！', {
          username: createdUser ? createdUser.username : this.data.formData.username,
          realName: this.data.formData.realName,
          phone: createdUser ? createdUser.phone : this.data.formData.phone,
          role: this.getSystemRoleLabel(this.data.formData.systemRole),
          projectRole: this.data.formData.projectRole,
          projectName: projectInfo.project_name || this.data.projectName,
          addedToProject: projectInfo.added_to_project_count > 0 ? '是' : '否',
          totalCount: response.total_count || 1,
          successCount: response.success_count || 0,
          failCount: response.fail_count || 0
        });
        
        // 设置刷新标记
        wx.setStorageSync('needRefreshTeamList', true);
        wx.setStorageSync('needRefreshUserList', true);
        
      } else {
        // 虽然请求成功，但没有创建用户
        this.showResultModal('fail', '创建失败', {
          error: '没有成功创建用户',
          details: this.formatBatchErrors(response)
        });
      }
    } else {
      // ❌ 创建失败
      this.showResultModal('fail', '创建失败', {
        error: response.msg || '创建用户失败，请重试',
        details: this.formatBatchErrors(response)
      });
    }
  },

  // 🆕 格式化批量创建的错误信息
  formatBatchErrors(response) {
    let errorDetails = '';
    
    if (response.invalid_records && response.invalid_records.length > 0) {
      const firstError = response.invalid_records[0];
      errorDetails += `数据验证错误：\n`;
      Object.entries(firstError.errors).forEach(([field, message]) => {
        const fieldNames = {
          'username': '用户名',
          'password': '密码',
          'phone': '手机号',
          'role': '角色',
          'email': '邮箱',
          'project_role': '项目角色'
        };
        errorDetails += `${fieldNames[field] || field}: ${message}\n`;
      });
    }
    
    if (response.failed_records && response.failed_records.length > 0) {
      const firstFailed = response.failed_records[0];
      errorDetails += `创建失败：${firstFailed.error}\n`;
    }
    
    return errorDetails || response.msg || '未知错误';
  },

  // 获取系统角色标签
  getSystemRoleLabel(roleValue) {
    const role = this.data.systemRoles.find(r => r.value === roleValue);
    return role ? role.label : '未知角色';
  },

  // 显示结果模态框
  showResultModal(type, message, details) {
    this.setData({
      showResultModal: true,
      resultType: type,
      resultMessage: message,
      resultDetails: details
    });
  },

  // 关闭结果模态框
  closeResultModal() {
    this.setData({
      showResultModal: false
    });
    
    // 如果是成功创建，返回上一页
    if (this.data.resultType === 'success') {
      setTimeout(() => {
        wx.navigateBack();
      }, 300);
    }
  },

  // 继续创建（成功后）
  continueCreate() {
    this.setData({
      showResultModal: false
    });
    
    // 重置表单，但保留一些信息
    const preservedData = {
      systemRole: this.data.formData.systemRole, // 保留角色选择
      projectRole: this.data.formData.projectRole
    };
    
    this.setData({
      formData: {
        username: '',
        realName: '',
        phone: '',
        email: '',
        password: '',
        confirmPassword: '',
        systemRole: preservedData.systemRole,
        projectRole: preservedData.projectRole,
        remarks: ''
      },
      formErrors: {},
      showPassword: false,
      showConfirmPassword: false
    });
    
    wx.showToast({
      title: '可以继续创建',
      icon: 'success'
    });
  },

  // 重试创建（失败后）
  retryCreate() {
    this.setData({
      showResultModal: false
    });
    
    // 重新提交表单
    setTimeout(() => {
      this.createUser();
    }, 300);
  },

  // 阻止事件冒泡
  stopPropagation() {
    // 阻止事件冒泡，用于模态框内容区域
  },

  // 页面卸载
  onUnload() {
    console.log('页面卸载');
  },

  // 页面显示
  onShow() {
    console.log('页面显示');
  },

  // 页面隐藏
  onHide() {
    console.log('页面隐藏');
  }
});