Page({
  data: {
    // 基础配置
    allTypes: ["RI", "RS", "CS", "SH18"], // 后端支持的类别列表（字符格式）
    selectedType: 0, // 控制picker显示的「数字索引」（核心：必须是数字）
    isEditMode: false,
    guidelineId: null,
    hasEditPermission: true,
    isMobile: false, // 是否为移动端
    currentView: "edit", // 移动端当前视图：edit/preview
    projects: [], // 项目列表（含ID和名称）
    selectedProject: null, // 选中的项目ID（用于提交）

    formData: {
      title: "",
      version: "V1.0",
      status: "draft",
      type: "", // 新增：存储最终传给后端的「类别字符」（如"RI"），与selectedType同步
      clauses: [], // 条款列表
      attachments: [] // 附件列表
    },
    projectNames: [], // 存储项目名称数组（供picker使用）
    selectedProjectIndex: 0, // 项目picker的索引（数字）
  },

  loadProjects() {
    // 从storage直接获取token（与其他界面保持一致）
    const token = wx.getStorageSync('token');
    if (!token) {
      wx.showToast({ title: "请先登录", icon: "none" });
      setTimeout(() => wx.navigateTo({ url: "/pages/login/login" }), 1000);
      return;
    }

    wx.request({
      url: "http://localhost:8000/projects/",
      method: "GET",
      header: { 
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      success: (res) => {
        // 处理401状态码（Token过期）
        if (res.statusCode === 401) {
          wx.showToast({ title: "登录已过期，请重新登录", icon: "none" });
          wx.removeStorageSync('token');
          setTimeout(() => wx.navigateTo({ url: "/pages/login/login" }), 1000);
          return;
        }

        if (res.data.code === 200) {
          const projects = res.data.data;
          // 提取项目名称数组（供picker显示）
          const projectNames = projects.map(p => p.name);
          // 编辑模式：根据已选项目ID，计算对应的picker索引
          let selectedProjectIndex = 0;
          if (this.data.isEditMode && this.data.selectedProject) {
            selectedProjectIndex = projects.findIndex(p => p.id == this.data.selectedProject) || 0;
          }

          this.setData({ 
            projects: projects,
            projectNames: projectNames,
            selectedProjectIndex: selectedProjectIndex,
            selectedProject: projects.length > 0 ? projects[selectedProjectIndex].id : null
          });
        }
      },
      fail: () => {
        wx.showToast({ title: "获取项目列表失败", icon: "none" });
      }
    });
  },
  
  // 项目选择器变更事件（通过索引获取项目ID）
  onProjectChange(e) {
    const index = e.detail.value;
    const selectedProject = this.data.projects[index]?.id;
    this.setData({
      selectedProjectIndex: index,
      selectedProject: selectedProject // 同步更新选中的项目ID（用于提交）
    });
  },

  // 【核心修复1】类别选择器变更事件：同步索引和字符
  onTypeChange(e) {
    const selectedIndex = e.detail.value; // 获取picker选中的「数字索引」
    const selectedTypeStr = this.data.allTypes[selectedIndex]; // 转成「类别字符」（如"RS"）
    
    // 同步更新两个关键数据：
    // 1. selectedType：控制picker显示（索引）
    // 2. formData.type：最终传给后端的字符
    this.setData({
      selectedType: selectedIndex,
      "formData.type": selectedTypeStr
    });
  },

  onLoad(options) {
    // 1. 适配设备类型
    this.setData({ isMobile: wx.getSystemInfoSync().screenWidth <= 768 });

    // 2. 检查登录状态（优先于其他操作）
    const token = wx.getStorageSync('token');
    const userInfo = wx.getStorageSync("userInfo") || {};
    
    if (!token) {
      wx.showToast({ title: "请先登录", icon: "none" });
      setTimeout(() => wx.navigateTo({ url: "/pages/login/login" }), 1000);
      return;
    }

    // 3. 权限校验（与后端一致：项目经理(1)和EHS专员(2)可操作）
    if (![1, 2].includes(userInfo.role)) {
      this.setData({ hasEditPermission: false });
      wx.showToast({ title: "无操作权限（仅项目经理和EHS专员可操作）", icon: "none" });
    }

    // 4. 初始化类别：默认选中第一个（同步索引和字符）
    this.setData({
      "formData.type": this.data.allTypes[0] // 初始字符：与selectedType=0对应
    });

    // 5. 加载项目列表
    this.loadProjects();

    // 6. 编辑模式：加载已有数据
    if (options.id) {
      this.setData({ isEditMode: true, guidelineId: options.id });
      this.loadGuidelineDetail(options.id);
    }

    // 7. 初始添加一条条款
    if (!options.id && this.data.formData.clauses.length === 0) {
      this.addClause();
    }
  },


  // 加载待编辑数据（回显时同步类别索引和字符）
  loadGuidelineDetail(id) {
    wx.showLoading({ title: "加载中..." });
    const token = wx.getStorageSync('token');
    
    if (!token) {
      wx.hideLoading();
      wx.showToast({ title: "请先登录", icon: "none" });
      return;
    }

    wx.request({
      url: `http://localhost:8000/api/safety-guidelines/${id}`,
      method: "GET",
      header: { 
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      success: (res) => {
        // 处理401状态码
        if (res.statusCode === 401) {
          wx.hideLoading();
          wx.showToast({ title: "登录已过期，请重新登录", icon: "none" });
          wx.removeStorageSync('token');
          setTimeout(() => wx.navigateTo({ url: "/pages/login/login" }), 1000);
          return;
        }

        wx.hideLoading();
        if (res.data.code === 200) {
          const data = res.data.data;
          // 处理附件大小文本
          const formattedAttachments = data.attachments.map(attach => ({
            ...attach,
            fileSizeText: this.formatFileSize(attach.fileSize)
          }));
          
          // 【核心修复2】回显类别：字符转索引，同步formData.type
          const selectedType = this.data.allTypes.indexOf(data.type) || 0; // 字符转索引（防止-1）
          
          this.setData({
            selectedType: selectedType, // 回显picker索引
            selectedProject: data.project, // 回显关联项目ID
            formData: {
              title: data.title,
              version: data.version,
              status: data.status,
              type: data.type, // 回显：直接用后端的类别字符（用于提交）
              clauses: data.clauses.map(clause => ({
                ...clause,
                uniqueId: Date.now() + Math.random()
              })),
              attachments: formattedAttachments
            }
          });

          // 重新计算项目索引（确保项目picker回显正确）
          if (this.data.projects.length > 0) {
            const selectedProjectIndex = this.data.projects.findIndex(p => p.id == data.project) || 0;
            this.setData({ selectedProjectIndex: selectedProjectIndex });
          }

          // 校验编辑权限（与后端一致）
          const userInfo = wx.getStorageSync("userInfo") || {};
          if (userInfo.role !== 1 && data.creator !== userInfo.id) {
            this.setData({ hasEditPermission: false });
          }
        } else {
          wx.showToast({ title: "加载失败", icon: "none" });
        }
      },
      fail: () => {
        wx.hideLoading();
        wx.showToast({ title: "网络错误", icon: "none" });
      }
    });
  },

  // 格式化文件大小
  formatFileSize(size) {
    if (size < 1024) return `${size}B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`;
    return `${(size / (1024 * 1024)).toFixed(1)}MB`;
  },

  // 切换视图（移动端）
  switchView(e) {
    this.setData({ currentView: e.currentTarget.dataset.view });
  },

  // 基础信息输入变化
  onInputChange(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ [`formData.${key}`]: e.detail.value });
  },

  // 条款内容变化
  onClauseChange(e) {
    const index = e.currentTarget.dataset.index;
    const clauses = [...this.data.formData.clauses];
    clauses[index].content = e.detail.value;
    this.setData({ "formData.clauses": clauses });
  },

  // 添加条款
  addClause() {
    const clauses = [...this.data.formData.clauses];
    clauses.push({
      content: "",
      isRequired: clauses.length < 17, // 前17条为必选
      uniqueId: Date.now() + Math.random()
    });
    this.setData({ "formData.clauses": clauses });
  },

  // 删除条款
  deleteClause(e) {
    const index = e.currentTarget.dataset.index;
    const clauses = [...this.data.formData.clauses];
    clauses.splice(index, 1);
    this.setData({ "formData.clauses": clauses });
  },

  // 加载供应商模板（【修复3】修正类别值，确保在allTypes中存在）
  loadTemplate() {
    wx.showModal({
      title: "加载模板",
      content: "确定加载供应商安全须知模板？现有条款将被覆盖",
      confirmText: "确认加载",
      success: (res) => {
        if (res.confirm) {
          const templateClauses = [
            { id: 1, content: "供应商进入现场前应接受相关的安全培训，了解项目现场危险源并遵守相应的控制措施。", isRequired: true, uniqueId: Date.now() + 1 },
            { id: 2, content: "供应商人员应该了解并严格遵守项目现场客户方及西门子的相关环境和职业健康安全管理规定及要求。", isRequired: true, uniqueId: Date.now() + 2 },
            { id: 3, content: "穿戴好必备的符合国家劳动防护用品相关标准的安全防护用品。", isRequired: true, uniqueId: Date.now() + 3 },
            { id: 18, content: "其它：与本人沟通的要求事项, 本人完全了解并愿意遵守。", isRequired: false, uniqueId: Date.now() + 18 }
          ];
          // 修正：allTypes中无"RS-供应商"，用"RS"（与allTypes数组匹配）
          const templateTypeIndex = this.data.allTypes.indexOf("RS");
          this.setData({
            "formData.clauses": templateClauses,
            selectedType: templateTypeIndex >= 0 ? templateTypeIndex : 0, // 确保索引有效
            "formData.type": templateTypeIndex >= 0 ? "RS" : this.data.allTypes[0] // 同步字符
          });
        }
      }
    });
  },

  // 选择附件
  chooseAttachment() {
    wx.chooseMessageFile({
      count: 1,
      type: "file",
      extension: [".pdf", ".doc", ".docx"],
      success: (res) => {
        const file = res.tempFiles[0];
        if (file.size > 10 * 1024 * 1024) {
          return wx.showToast({ title: "文件超过10MB限制", icon: "none" });
        }
        const fileType = file.name.split(".").pop().toLowerCase();
        const attachments = [...this.data.formData.attachments];
        attachments.push({
          fileName: file.name,
          fileSize: file.size,
          fileSizeText: this.formatFileSize(file.size),
          fileType,
          fileId: `temp-${Date.now()}`,
          tempPath: file.path
        });
        this.setData({ "formData.attachments": attachments });
      }
    });
  },

  // 删除附件
  deleteAttachment(e) {
    const index = e.currentTarget.dataset.index;
    const attachments = [...this.data.formData.attachments];
    attachments.splice(index, 1);
    this.setData({ "formData.attachments": attachments });
  },

  // 提交表单（【优化】直接用formData.type，无需再计算）
  submitForm() {
    const { title, version, clauses, status, type } = this.data.formData; // 直接取formData.type
    const projectId = this.data.selectedProject;
    const token = wx.getStorageSync('token');

    // 增强表单校验（新增：校验类别）
    if (!type) return wx.showToast({ title: "请选择所属类别", icon: "none" });
    if (!title.trim()) return wx.showToast({ title: "请输入标题", icon: "none" });
    if (!projectId) return wx.showToast({ title: "请选择关联项目", icon: "none" });
    if (clauses.length === 0) return wx.showToast({ title: "至少添加一条条款", icon: "none" });
    if (clauses.some(clause => !clause.content.trim())) return wx.showToast({ title: "条款内容不能为空", icon: "none" });
    if (!token) {
      wx.showToast({ title: "请先登录", icon: "none" });
      return;
    }

    wx.showLoading({ title: "提交中..." });
    const submitData = {
      type: type, // 直接传formData.type（字符格式，符合后端要求）
      title,
      version,
      status,
      project: projectId,
      clauses: clauses.map((clause, index) => ({
        clause_no: index + 1,
        content: clause.content,
        is_required: clause.isRequired
      }))
    };

    // 接口路径配置
    const requestConfig = this.data.isEditMode
      ? { url: `http://localhost:8000/api/safety-guidelines/${this.data.guidelineId}`, method: "PUT" }
      : { url: "http://localhost:8000/api/safety-guidelines/", method: "POST" };

    wx.request({
      ...requestConfig,
      header: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      data: submitData,
      success: (res) => {
        // 处理401状态码
        if (res.statusCode === 401) {
          wx.hideLoading();
          wx.showToast({ title: "登录已过期，请重新登录", icon: "none" });
          wx.removeStorageSync('token');
          setTimeout(() => wx.navigateTo({ url: "/pages/login/login" }), 1000);
          return;
        }

        if (res.data.code === 200 || res.data.code === 201) {
          const guidelineId = this.data.isEditMode ? this.data.guidelineId : res.data.data.id;
          this.uploadAttachments(guidelineId, 0);
        } else {
          wx.hideLoading();
          wx.showToast({ title: res.data.message || "提交失败", icon: "none" });
        }
      },
      fail: () => {
        wx.hideLoading();
        wx.showToast({ title: "网络错误", icon: "none" });
      }
    });
  },

  // 上传附件
  uploadAttachments(guidelineId, index) {
    const token = wx.getStorageSync('token');
    if (!token) {
      wx.hideLoading();
      wx.showToast({ title: "请先登录", icon: "none" });
      return;
    }

    if (index >= this.data.formData.attachments.length) {
      wx.hideLoading();
      wx.showToast({ title: this.data.isEditMode ? "修改成功" : "创建成功" });
      setTimeout(() => wx.navigateBack(), 1000);
      return;
    }

    const file = this.data.formData.attachments[index];
    if (!file.tempPath) { // 非新上传的附件（编辑模式）
      this.uploadAttachments(guidelineId, index + 1);
      return;
    }

    wx.uploadFile({
      url: `http://localhost:8000/api/safety-guidelines/${guidelineId}/attachments`,
      filePath: file.tempPath,
      name: "file",
      header: { "Authorization": `Bearer ${token}` },
      success: (res) => {
        // 处理401状态码
        const resData = JSON.parse(res.data);
        if (resData.statusCode === 401) {
          wx.hideLoading();
          wx.showToast({ title: "登录已过期，请重新登录", icon: "none" });
          wx.removeStorageSync('token');
          setTimeout(() => wx.navigateTo({ url: "/pages/login/login" }), 1000);
          return;
        }
        this.uploadAttachments(guidelineId, index + 1);
      },
      fail: () => {
        wx.hideLoading();
        wx.showToast({ title: `附件${index + 1}上传失败`, icon: "none" });
      }
    });
  },

  // 取消编辑
  cancelEdit() {
    wx.navigateBack();
  },

  // 返回上一页
  navigateBack() {
    wx.navigateBack();
  }
});