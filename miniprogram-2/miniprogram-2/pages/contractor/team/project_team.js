// project_team.js
Page({
  data: {
    projectId: null,
    projectName: '默认项目',
    projectInfo: {
      name: '默认项目项目',
      code: 'PRJ-2023-0567'
    },
    searchKey: '',
    
    // 🔄 筛选相关（重命名）
    filterRoleIndex: 0,
    statusIndex: 0,
    filterRoles: ['全部角色', '管理人员', '现场人员', '访问者'],  // 用于列表筛选
    statuses: ['全部状态', '有效', '已过期'],
    
    staffList: [],
    originalStaffList: [],
    stats: {
      totalCount: 24,
      workerCount: 18,
      visitorCount: 6,
      weekChange: 3,
      workerWeekChange: 2,
      visitorWeekChange: -1
    },
    totalCount: 0,
    currentPage: 1,
    pageSize: 10,
    totalPages: 1,
    loading: true,
    showBatchImportModal: false,
    selectedExcelFile: null,
    tempFilePath: null,
    importProgress: {
      total: 0,
      success: 0,
      fail: 0,
      processing: false
    },
    
    // 🔄 批量导入相关（重命名）
    importProjectRoles: [  // 用于批量导入时选择项目角色
      { value: '普通员工', label: '普通员工' },
      { value: '安全员', label: '安全员' },
      { value: '技术员', label: '技术员' },
      { value: '质检员', label: '质检员' },
      { value: '班组长', label: '班组长' },
      { value: '电工', label: '电工' },
      { value: '焊工', label: '焊工' }
    ],
    selectedProjectRole: '普通员工',
    selectedProjectRoleIndex: 0,
    
    importSettings: {
      autoAddToProject: true,
      defaultProjectRole: '普通员工',
      allowRoleSelection: true
    },
    
    lastImportResult: null
  },

  // 页面加载
  onLoad(options) {
    console.log('页面加载，参数:', options);
    if (options.projectId && options.projectName) {
      this.setData({
        projectId: options.projectId,
        projectName: decodeURIComponent(options.projectName),
        'projectInfo.name': decodeURIComponent(options.projectName)
      });
      
      // 加载项目详情
      this.loadProjectDetails();
      
      // 加载人员列表
      this.loadStaffList();
    } else {
      wx.showToast({
        title: '缺少项目信息',
        icon: 'none'
      });
      setTimeout(() => {
        wx.navigateBack();
      }, 1500);
    }
  },

  // 页面显示时刷新数据
  onShow() {
    // 检查是否需要刷新数据
    const needRefresh = wx.getStorageSync('needRefreshTeamList');
    if (needRefresh) {
      console.log('检测到需要刷新列表');
      this.loadStaffList();
      wx.removeStorageSync('needRefreshTeamList');
    }
  },

  // 加载项目详情
  loadProjectDetails() {
    console.log('开始加载项目详情，项目ID:', this.data.projectId);
    const token = wx.getStorageSync('token');
    if (!token) {
      wx.showToast({
        title: '请先登录',
        icon: 'none'
      });
      return;
    }

    wx.request({
      url: `http://localhost:8000/projects/${this.data.projectId}/`,
      method: 'GET',
      header: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      success: (res) => {
        console.log('项目详情请求成功，状态码:', res.statusCode);
        console.log('项目详情响应数据:', res.data);
        if (res.statusCode === 200 && res.data.code === 200) {
          const projectData = res.data.data;
          this.setData({
            projectInfo: {
              name: projectData.name,
              code: projectData.code
            }
          });
        } else {
          wx.showToast({
            title: '获取项目详情失败',
            icon: 'none'
          });
        }
      },
      fail: (err) => {
        console.error('获取项目详情失败:', err);
      }
    });
  },

  // 加载人员列表
  loadStaffList() {
    console.log('开始加载人员列表');
    this.setData({ loading: true });
    
    const token = wx.getStorageSync('token');
    if (!token) {
      this.setData({ loading: false });
      wx.showToast({
        title: '请先登录',
        icon: 'none'
      });
      return;
    }

    wx.request({
      url: `http://localhost:8000/projects/${this.data.projectId}/team/`,
      method: 'GET',
      header: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      success: (res) => {
        console.log('人员列表请求成功，状态码:', res.statusCode);
        console.log('人员列表响应数据:', res.data);
        
        if (res.statusCode === 200) {
          let staffData = [];
          let statsData = {};
          
          // 🔄 根据后端返回的数据结构调整
          if (res.data.code === 200) {
            staffData = res.data.data || [];
            statsData = res.data.statistics || {};
          }
          
          // 计算总页数
          const totalPages = Math.ceil(staffData.length / this.data.pageSize);
          
          // 🔄 使用后端返回的统计数据
          this.setData({
            originalStaffList: staffData,
            staffList: this.paginateData(staffData, this.data.currentPage),
            totalCount: staffData.length,
            totalPages: totalPages || 1,
            stats: {
              totalCount: statsData.total_count || staffData.length,
              workerCount: statsData.worker_count || 0,
              visitorCount: statsData.visitor_count || 0,
              managerCount: statsData.manager_count || 0,  // 🆕 添加管理人员统计
              weekChange: 3, // 这里应该从后端获取，暂时使用静态数据
              workerWeekChange: 2,
              visitorWeekChange: -1
            },
            loading: false
          });
        } else {
          this.setData({ loading: false });
          wx.showToast({
            title: '获取人员列表失败',
            icon: 'none'
          });
        }
      },
      fail: (err) => {
        console.error('获取人员列表失败:', err);
        this.setData({ loading: false });
        wx.showToast({
          title: '网络错误，请重试',
          icon: 'none'
        });
      }
    });
  },

  // 分页处理
  paginateData(data, page) {
    const pageSize = this.data.pageSize;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    return data.slice(start, end);
  },

  // 上一页
  prevPage() {
    if (this.data.currentPage > 1) {
      const newPage = this.data.currentPage - 1;
      this.setData({
        currentPage: newPage,
        staffList: this.paginateData(this.data.originalStaffList, newPage)
      });
    }
  },

  // 下一页
  nextPage() {
    if (this.data.currentPage < this.data.totalPages) {
      const newPage = this.data.currentPage + 1;
      this.setData({
        currentPage: newPage,
        staffList: this.paginateData(this.data.originalStaffList, newPage)
      });
    }
  },

  // 返回上一页
  navBack() {
    wx.navigateBack();
  },

  // 搜索输入处理
  onSearchInput(e) {
    const searchKey = e.detail.value.trim();
    this.setData({ searchKey });
    
    if (!searchKey) {
      // 如果搜索关键词为空，恢复原始列表
      this.applyFilters();
      return;
    }
    
    // 根据关键词筛选
    const filtered = this.data.originalStaffList.filter(staff => 
      staff.name.includes(searchKey) || 
      staff.phone.includes(searchKey) || 
      (staff.idCard && staff.idCard.includes(searchKey))
    );
    
    this.setData({
      staffList: this.paginateData(filtered, 1),
      currentPage: 1,
      totalPages: Math.ceil(filtered.length / this.data.pageSize) || 1,
      totalCount: filtered.length
    });
  },

  // 角色筛选变化
  onRoleChange(e) {
    const index = e.detail.value;
    this.setData({
      filterRoleIndex: index  // 改为 filterRoleIndex
    });
    this.filterStaffList();
  },
  
  // 🔄 项目角色选择
  onProjectRoleChange(e) {
    const index = e.detail.value;
    const selectedRole = this.data.importProjectRoles[index];  // 改为 importProjectRoles
    
    this.setData({
      selectedProjectRoleIndex: index,
      selectedProjectRole: selectedRole.value
    });
    
    console.log('选择的项目角色:', selectedRole.label);
  },

  // 状态筛选变化
  onStatusChange(e) {
    this.setData({
      statusIndex: parseInt(e.detail.value)
    });
    this.applyFilters();
  },

  // 应用所有筛选条件
  applyFilters() {
    let filtered = [...this.data.originalStaffList];
    
    // 应用搜索关键词
    if (this.data.searchKey) {
      filtered = filtered.filter(staff => 
        staff.name.includes(this.data.searchKey) || 
        staff.phone.includes(this.data.searchKey) || 
        (staff.idCard && staff.idCard.includes(this.data.searchKey))
      );
    }
    
    // 🔄 修正：使用 filterRoleIndex 而不是 roleIndex
    if (this.data.filterRoleIndex > 0) {
      let roleFilter;
      switch(this.data.filterRoleIndex) {
        case 1: // 管理人员
          roleFilter = [1, 2]; // 项目经理、EHS专员
          break;
        case 2: // 现场人员
          roleFilter = [3, 4]; // 分包商负责人、分包商员工
          break;
        case 3: // 访问者
          roleFilter = [5]; // 访问者角色（如果有）
          break;
        default:
          roleFilter = [];
      }
      
      if (roleFilter.length > 0) {
        filtered = filtered.filter(staff => roleFilter.includes(staff.role));
      }
    }
    
    // 应用状态筛选
    if (this.data.statusIndex > 0) {
      const statusFilter = this.data.statusIndex === 1 ? 'active' : 'inactive';
      filtered = filtered.filter(staff => staff.status === statusFilter);
    }
    
    // 更新列表和分页信息
    this.setData({
      staffList: this.paginateData(filtered, 1),
      currentPage: 1,
      totalPages: Math.ceil(filtered.length / this.data.pageSize) || 1,
      totalCount: filtered.length
    });
  },
  
  // 🆕 添加缺失的方法
  filterStaffList() {
    this.applyFilters();
  },

  // 跳转到新增人员页面
  showAddStaffModal() {
    wx.navigateTo({
      url: `/pages/contractor/team/creat_staff?projectId=${this.data.projectId}&projectName=${encodeURIComponent(this.data.projectName)}`
    });
  },

  // 显示批量导入弹窗
  showBatchImportModal() {
    console.log('显示批量导入弹窗');
    this.setData({ 
      showBatchImportModal: true,
      selectedExcelFile: null,
      tempFilePath: null,
      importProgress: {
        total: 0,
        success: 0,
        fail: 0,
        processing: false
      }
    });
  },

  // 隐藏批量导入弹窗
  hideBatchImportModal() {
    console.log('隐藏批量导入弹窗');
    this.setData({ showBatchImportModal: false });
  },

  // 阻止事件冒泡
  stopPropagation(e) {
    // 阻止事件冒泡
  },

  // 选择Excel文件
  chooseExcelFile() {
    console.log('开始选择Excel文件');
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['xlsx', 'xls'],
      success: (res) => {
        console.log('文件选择成功:', res);
        const file = res.tempFiles[0];
        if (file) {
          // 检查文件类型
          const fileName = file.name || '';
          const fileExt = fileName.substring(fileName.lastIndexOf('.') + 1).toLowerCase();
          console.log('文件名:', fileName, '扩展名:', fileExt);
          
          if (fileExt !== 'xlsx' && fileExt !== 'xls') {
            wx.showToast({
              title: '请选择Excel文件(.xlsx或.xls)',
              icon: 'none'
            });
            return;
          }
          
          // 检查文件大小（限制为2MB）
          console.log('文件大小:', (file.size / 1024).toFixed(2) + 'KB');
          if (file.size > 2 * 1024 * 1024) {
            wx.showToast({
              title: '文件大小不能超过2MB',
              icon: 'none'
            });
            return;
          }
          
          // 更新UI显示选中的文件
          this.setData({
            selectedExcelFile: {
              name: file.name,
              size: (file.size / 1024).toFixed(2) + 'KB'
            },
            tempFilePath: file.path
          });
          console.log('已设置选中文件:', file.name, '路径:', file.path);
        }
      },
      fail: (err) => {
        console.error('选择文件失败:', err);
      }
    });
  },

  // 清除选中的文件
  clearSelectedFile() {
    console.log('清除选中文件');
    this.setData({
      selectedExcelFile: null,
      tempFilePath: null
    });
  },

  // 下载导入模板
  downloadTemplate() {
    console.log('显示导入模板信息');
    wx.showModal({
      title: '导入模板格式',
      content: '请按照以下格式创建Excel文件：\n\nusername | password | phone | role | email\n\n示例：\nzhang_san | Password123 | 13800138000 | 3 | zhangsan@gmail.com\nli_si | Password456 | 13900139000 | 4 | lisi@gmail.com',
      showCancel: false
    });
  },
  showImportDetails() {
    const result = this.data.lastImportResult;
    if (!result) return;
    
    let detailMessage = `导入统计：\n`;
    detailMessage += `• 总计：${result.total_count} 条记录\n`;
    detailMessage += `• 成功：${result.success_count} 个用户\n`;
    detailMessage += `• 失败：${result.fail_count} 个用户\n`;
    
    if (result.project_info) {
      detailMessage += `\n项目关联：\n`;
      detailMessage += `• 项目：${result.project_info.project_name}\n`;
      detailMessage += `• 新增成员：${result.project_info.added_to_project_count} 人\n`;
      detailMessage += `• 已存在成员：${result.project_info.members_already_existed || 0} 人`;
    }
    
    wx.showModal({
      title: '导入详情',
      content: detailMessage,
      showCancel: false,
      confirmText: '知道了'
    });
  },
  
  // 🆕 显示导入错误详情
  showImportErrors(response) {
    const errors = response.invalid_records || [];
    if (errors.length === 0) return;
    
    let errorMessage = '导入错误详情：\n\n';
    errors.slice(0, 5).forEach((error, index) => {
      errorMessage += `${index + 1}. 第${error.row}行：\n`;
      Object.entries(error.errors).forEach(([field, msg]) => {
        errorMessage += `   ${field}: ${msg}\n`;
      });
      errorMessage += '\n';
    });
    
    if (errors.length > 5) {
      errorMessage += `... 还有 ${errors.length - 5} 个错误`;
    }
    
    wx.showModal({
      title: '错误详情',
      content: errorMessage,
      showCancel: false,
      confirmText: '知道了'
    });
  },
  
  // 🆕 加载项目详细信息
  loadProjectInfo(projectId) {
    const token = wx.getStorageSync('token');
    
    wx.request({
      url: `http://localhost:8000/projects/${projectId}/`,
      method: 'GET',
      header: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      success: (res) => {
        if (res.statusCode === 200 && res.data.code === 200) {
          const projectData = res.data.data;
          this.setData({
            projectInfo: {
              name: projectData.name,
              code: projectData.code
            },
            projectName: projectData.name
          });
          console.log('项目信息加载成功:', projectData);
        }
      },
      fail: (err) => {
        console.error('加载项目信息失败:', err);
      }
    });
  },
  // 显示导入说明
  showImportHelp() {
    console.log('显示导入说明');
    wx.showModal({
      title: '批量导入说明',
      content: '1. 请按照模板格式填写数据\n2. 必填字段：用户名(username)、密码(password)、手机号(phone)、角色(role)\n3. 用户名和手机号必须唯一\n4. 密码长度不少于6位\n5. 角色代码：1=项目经理, 2=EHS专员, 3=分包商负责人, 4=分包商员工\n6. 文件大小不超过2MB\n7. 最多支持导入500条记录',
      showCancel: false
    });
  },

  // 确认导入Excel
  confirmImport() {
    console.log('开始确认导入Excel');
    if (!this.data.tempFilePath) {
      console.log('未选择文件');
      wx.showToast({
        title: '请先选择Excel文件',
        icon: 'none'
      });
      return;
    }
    
    console.log('选择的文件路径:', this.data.tempFilePath);
    
    // 显示加载提示
    wx.showLoading({ title: '处理中...' });
    
    const token = wx.getStorageSync('token');
    console.log('获取到的token:', token ? '有效' : '无效');
    
    if (!token) {
      wx.hideLoading();
      wx.showToast({ title: '请先登录', icon: 'none' });
      return;
    }
    
    // 设置导入进度状态
    this.setData({
      'importProgress.processing': true
    });
    
    // 获取当前用户的公司ID
    const userInfo = wx.getStorageSync('userInfo');
    console.log('用户信息:', userInfo);
    const companyId = userInfo && userInfo.company ? userInfo.company.id : null;
    console.log('公司ID:', companyId);
    
    if (!companyId) {
      wx.hideLoading();
      wx.showToast({ title: '获取公司信息失败', icon: 'none' });
      return;
    }
    
    // 上传Excel文件
    console.log('准备发送上传请求到:', 'http://localhost:8000/api/test-upload/');
    console.log('文件路径:', this.data.tempFilePath);
    console.log('公司ID:', companyId);
    
    wx.uploadFile({
      url: 'http://localhost:8000/api/users/batch-import/',
      filePath: this.data.tempFilePath,
      name: 'file',
      header: {
        'Authorization': 'Bearer ' + token
      },
      formData: {
        company_id: companyId,
        project_id: this.data.projectId || '',  // 🆕 添加项目ID
        project_role: this.data.selectedProjectRole || '员工'  // 🆕 添加项目角色（可选）
      },
      success: (res) => {
        console.log('上传成功，状态码:', res.statusCode);
        console.log('响应数据:', res.data);
        
        wx.hideLoading();
        
        // 解析返回的JSON
        let response;
        try {
          response = JSON.parse(res.data);
          console.log('解析后的响应:', response);
        } catch (e) {
          console.error('解析响应失败:', e);
          response = { code: 500, msg: '解析响应失败' };
        }
        
        if (res.statusCode === 200 && response.code === 200) {
          // 导入成功
          console.log('导入成功');
          this.hideBatchImportModal();
          
          // 🆕 构建更详细的成功消息
          let successMessage = `成功导入 ${response.success_count || 0} 个用户`;
          
          // 添加失败信息
          if (response.fail_count && response.fail_count > 0) {
            successMessage += `，失败 ${response.fail_count} 个`;
          }
          
          // 🆕 添加项目关联信息
          if (response.project_info && response.project_info.added_to_project_count > 0) {
            successMessage += `\n其中 ${response.project_info.added_to_project_count} 人已添加到项目团队`;
          }
          
          // 显示导入结果
          wx.showModal({
            title: '导入成功',
            content: successMessage,
            showCancel: false,
            success: () => {
              // 🆕 设置多个刷新标记
              wx.setStorageSync('needRefreshUserList', true);
              wx.setStorageSync('needRefreshTeamList', true);  // 项目团队列表也需要刷新
              
              // 🆕 如果当前在项目团队页面，直接刷新列表
              if (typeof this.loadStaffList === 'function') {
                this.loadStaffList();
              }
            }
          });
        } else {
          // 导入失败
          console.log('导入失败:', response);
          
          // 🆕 更详细的错误信息显示
          let errorMessage = response.msg || '请检查文件格式是否正确';
          
          // 如果有具体的错误记录，显示部分错误信息
          if (response.invalid_records && response.invalid_records.length > 0) {
            const firstError = response.invalid_records[0];
            errorMessage += `\n\n示例错误（第${firstError.row}行）：`;
            const errors = Object.values(firstError.errors);
            errorMessage += errors.slice(0, 2).join('；');  // 只显示前两个错误
          }
          
          wx.showModal({
            title: '导入失败',
            content: errorMessage,
            showCancel: false,
            confirmText: '我知道了'
          });
        }
      },
      fail: (err) => {
        console.error('上传请求失败:', err);
        wx.hideLoading();
        
        // 🆕 更具体的网络错误处理
        let errorMsg = '网络错误，请重试';
        if (err.errMsg) {
          if (err.errMsg.includes('timeout')) {
            errorMsg = '请求超时，请检查网络连接';
          } else if (err.errMsg.includes('fail')) {
            errorMsg = '上传失败，请检查文件是否损坏';
          }
        }
        
        wx.showToast({
          title: errorMsg,
          icon: 'none',
          duration: 3000
        });
      },
      complete: () => {
        console.log('上传请求完成');
        // 重置导入进度状态
        this.setData({
          'importProgress.processing': false
        });
      }
    });
  },

  // 编辑人员信息
  editStaff(e) {
    const staff = e.currentTarget.dataset.item;
    // 跳转到编辑页面
    wx.navigateTo({
      url: `/pages/contractor/team/edit-staff?projectId=${this.data.projectId}&staffId=${staff.id}`
    });
  },

  // 删除人员
  deleteStaff(e) {
    const staffId = e.currentTarget.dataset.id;
    
    wx.showModal({
      title: '确认删除',
      content: '确定要删除该人员吗？此操作不可撤销。',
      success: (res) => {
        if (res.confirm) {
          // 用户点击了确定
          this.performDeleteStaff(staffId);
        }
      }
    });
  },
  // 执行删除操作
  performDeleteStaff(staffId) {
    // 显示加载提示
    wx.showLoading({ title: '删除中...' });
    
    const token = wx.getStorageSync('token');
    if (!token) {
      wx.hideLoading();
      wx.showToast({ title: '请先登录', icon: 'none' });
      return;
    }
    
    wx.request({
      url: `http://localhost:8000/projects/team/${staffId}/`,
      method: 'DELETE',
      header: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      success: (res) => {
        wx.hideLoading();
        
        if (res.statusCode === 200 || res.statusCode === 204) {
          wx.showToast({
            title: '删除成功',
            icon: 'success'
          });
          
          // 刷新人员列表
          this.loadStaffList();
        } else {
          wx.showToast({
            title: '删除失败',
            icon: 'none'
          });
        }
      },
      fail: (err) => {
        wx.hideLoading();
        console.error('删除人员失败:', err);
        wx.showToast({
          title: '网络错误，请重试',
          icon: 'none'
        });
      }
    });
  }
});