// pages/manage/safety/single-guideline.js
Page({
  /**
   * 页面的初始数据
   */
  data: {
    // 安全须知ID
    guidelineId: null,
    // 安全须知详情数据
    guideline: {
      title: '',         // 标题
      type: '',          // 类型（RI/RS等）
      project_name: '',  // 项目名称
      content: '',       // 核心内容（富文本或长文本）
      clauses: [],       // 条款列表
      attachments: [],   // 附件列表
      status: 'draft',   // 状态
      create_time: ''    // 创建时间
    },
    // 编辑模式状态（false：查看模式，true：编辑模式）
    isEditMode: false,
    // 原始数据备份（用于取消编辑时恢复）
    originalGuideline: null,
    // 加载状态
    loading: true,
    // 错误信息
    error: null,
    // 提交状态（防止重复提交）
    submitting: false
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    const { id } = options;
    if (id) {
      this.setData({ guidelineId: id });
      // 加载安全须知详情
      this.loadGuidelineDetail(id);
    } else {
      this.setData({
        loading: false,
        error: '未获取到安全须知ID'
      });
    }
  },

  /**
   * 加载安全须知详情
   */
  loadGuidelineDetail(id) {
    this.setData({ loading: true });
    
    const token = wx.getStorageSync('token');
    if (!token) {
      this.setData({
        loading: false,
        error: '请先登录'
      });
      return;
    }

    // 调用后端接口获取单条安全须知的完整内容
    wx.request({
      url: `http://localhost:8000/api/safety-guidelines/${id}/`,
      method: 'GET',
      header: {
        'content-type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      success: (res) => {
        if (res.statusCode === 200 && res.data.code === 200) {
          const guideline = res.data.data;
          // 格式化数据（如日期、状态文本）
          const processed = {
            ...guideline,
            create_time: this.formatDate(guideline.create_time),
            status_text: this.getStatusText(guideline.status)
          };
          
          this.setData({
            guideline: processed,
            // 备份原始数据（用于取消编辑）
            originalGuideline: JSON.parse(JSON.stringify(processed)),
            loading: false,
            error: null
          });
        } else {
          this.setData({
            loading: false,
            error: res.data.message || '获取详情失败'
          });
        }
      },
      fail: (err) => {
        this.setData({
          loading: false,
          error: '网络错误，无法加载详情'
        });
        console.error('加载详情失败:', err);
      }
    });
  },

  /**
   * 切换到编辑模式
   */
  switchToEditMode() {
    this.setData({ isEditMode: true });
  },

  /**
   * 取消编辑（恢复原始数据）
   */
  cancelEdit() {
    this.setData({
      isEditMode: false,
      guideline: JSON.parse(JSON.stringify(this.data.originalGuideline))
    });
  },

  /**
   * 保存修改（提交到后端）
   */
  saveChanges() {
    if (this.data.submitting) return; // 防止重复提交
    
    const { guidelineId, guideline } = this.data;
    // 简单验证
    if (!guideline.title.trim()) {
      wx.showToast({ title: '标题不能为空', icon: 'none' });
      return;
    }
    if (!guideline.content.trim()) {
      wx.showToast({ title: '内容不能为空', icon: 'none' });
      return;
    }

    this.setData({ submitting: true });
    const token = wx.getStorageSync('token');

    // 调用后端更新接口
    wx.request({
      url: `http://localhost:8000/api/safety-guidelines/${guidelineId}/`,
      method: 'PUT', // 或PATCH，根据后端接口设计
      header: {
        'content-type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      data: {
        // 只传递需要更新的字段（根据后端需求调整）
        title: guideline.title,
        content: guideline.content,
        clauses: guideline.clauses,
        status: guideline.status,
        project_name: guideline.project_name
      },
      success: (res) => {
        this.setData({ submitting: false });
        
        if (res.statusCode === 200 && res.data.code === 200) {
          wx.showToast({ title: '保存成功', icon: 'success' });
          // 更新本地数据和备份
          const updated = {
            ...res.data.data,
            create_time: this.formatDate(res.data.data.create_time),
            status_text: this.getStatusText(res.data.data.status)
          };
          this.setData({
            guideline: updated,
            originalGuideline: JSON.parse(JSON.stringify(updated)),
            isEditMode: false // 保存后切换回查看模式
          });
        } else {
          wx.showToast({ 
            title: res.data.message || '保存失败', 
            icon: 'none' 
          });
        }
      },
      fail: (err) => {
        this.setData({ submitting: false });
        wx.showToast({ title: '网络错误，保存失败', icon: 'none' });
        console.error('保存修改失败:', err);
      }
    });
  },

  /**
   * 输入框内容变化时更新数据
   */
  onInputChange(e) {
    const { field } = e.currentTarget.dataset;
    this.setData({
      [`guideline.${field}`]: e.detail.value
    });
  },

  /**
   * 状态变更（生效/草稿/下架）
   */
  onStatusChange(e) {
    this.setData({
      'guideline.status': e.detail.value,
      'guideline.status_text': this.getStatusText(e.detail.value)
    });
  },

  /**
   * 添加条款
   */
  addClause() {
    const { clauses } = this.data.guideline;
    const newClauses = [...clauses, { id: Date.now(), content: '' }];
    this.setData({ 'guideline.clauses': newClauses });
  },

  /**
   * 删除条款
   */
  deleteClause(e) {
    const { index } = e.currentTarget.dataset;
    const { clauses } = this.data.guideline;
    const newClauses = clauses.filter((_, i) => i !== index);
    this.setData({ 'guideline.clauses': newClauses });
  },

  /**
   * 更新条款内容
   */
  updateClauseContent(e) {
    const { index } = e.currentTarget.dataset;
    const value = e.detail.value;
    const { clauses } = this.data.guideline;
    clauses[index].content = value;
    this.setData({ 'guideline.clauses': clauses });
  },

  /**
   * 上传附件
   */
  uploadAttachment() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      success: (res) => {
        const tempFilePath = res.tempFiles[0].path;
        const fileName = res.tempFiles[0].name;
        
        // 显示上传中提示
        wx.showLoading({ title: '上传中...' });
        
        // 调用文件上传接口（需后端支持）
        wx.uploadFile({
          url: `http://localhost:8000/api/safety-guidelines/${this.data.guidelineId}/attachments/`,
          filePath: tempFilePath,
          name: 'file', // 与后端表单字段名一致
          header: {
            'Authorization': `Bearer ${wx.getStorageSync('token')}`
          },
          formData: { 'file_name': fileName },
          success: (uploadRes) => {
            wx.hideLoading();
            const data = JSON.parse(uploadRes.data);
            if (uploadRes.statusCode === 200 && data.code === 200) {
              // 上传成功，更新附件列表
              const { attachments } = this.data.guideline;
              attachments.push(data.data);
              this.setData({ 'guideline.attachments': attachments });
              wx.showToast({ title: '上传成功', icon: 'success' });
            } else {
              wx.showToast({ title: '上传失败', icon: 'none' });
            }
          },
          fail: (err) => {
            wx.hideLoading();
            wx.showToast({ title: '上传失败', icon: 'none' });
            console.error('附件上传失败:', err);
          }
        });
      }
    });
  },

  /**
   * 下载附件
   */
  downloadAttachment(e) {
    const { url, name } = e.currentTarget.dataset;
    wx.downloadFile({
      url: url,
      header: { 'Authorization': `Bearer ${wx.getStorageSync('token')}` },
      success: (res) => {
        if (res.statusCode === 200) {
          wx.saveFile({
            tempFilePath: res.tempFilePath,
            success: (saveRes) => {
              wx.showToast({ title: '下载成功', icon: 'success' });
              // 打开文件
              wx.openDocument({
                filePath: saveRes.savedFilePath,
                showMenu: true
              });
            }
          });
        }
      }
    });
  },

  /**
   * 格式化日期
   */
  formatDate(dateString) {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
    } catch (e) {
      return dateString;
    }
  },

  /**
   * 获取状态文本
   */
  getStatusText(status) {
    const statusMap = {
      'active': '生效中',
      'draft': '草稿',
      'inactive': '已下架'
    };
    return statusMap[status] || status;
  },

  /**
   * 返回上一页
   */
  navigateBack() {
    wx.navigateBack({ delta: 1 });
  }
});
