// pages/admin/match-guideline/match-guideline.js
Page({
  data: {
    // 步骤控制
    currentStep: 1, // 当前步骤（1-4）

    // 步骤1：项目数据
    projectList: [], // 项目列表（[{id, name}]）
    selectedProjectIndex: 0,
    selectedProjectId: null,
    selectedProjectName: '',
    loadingProjects: true,

    // 步骤2：人员数据
    memberList: [], // 后端返回原始列表（字段：id、name、membership_id等）
    filteredMemberList: [], // 筛选后列表（强制显示所有，无类型筛选）
    selectedMemberIds: [], // 选中的人员ID数组（存数字类型ID，与后端一致）
    selectedMembers: [], // 选中的人员详情（用于确认页）
    selectedMemberMap: {}, // 用于 WXML 快速判断成员是否选中
    isSelectAllMembers: false,
    loadingMembers: false,
    typeOptions: ['所有员工', '内部员工', '分包商员工'],
    selectedTypeIndex: 0,

    // 步骤3：安全须知数据
    guidelineGroups: [], // 按类型分组的须知（[{type: 'RI', list: []}, ...]）
    selectedGuidelineIds: [], // 选中的须知ID数组
    selectedGuidelines: [], // 选中的须知详情（用于确认页）
    selectedGuidelineMap: {}, // 用于 WXML 快速判断须知是否选中
    isSelectAllGuidelines: false,
    loadingGuidelines: false,

    // 步骤4：确认提交数据
    showMemberDetail: false, // 是否展开人员详情
    showGuidelineDetail: false, // 是否展开须知详情
    validityOptions: ['24小时', '48小时', '72小时', '永久有效'], // 有效期选项
    selectedValidityIndex: 0, // 默认24小时
    submitting: false // 提交中状态
  },

  onLoad() {
    // 加载步骤1：项目列表
    this.loadProjectList();
  },

  // 辅助函数：更新 selectedMemberMap
  updateSelectedMemberMap(selectedIds) {
    const map = {};
    (selectedIds || []).forEach(id => map[id] = true);
    this.setData({ selectedMemberMap: map });
  },

  // 辅助函数：更新 selectedGuidelineMap
  updateSelectedGuidelineMap(selectedIds) {
    const map = {};
    (selectedIds || []).forEach(id => map[id] = true);
    this.setData({ selectedGuidelineMap: map });
  },

  // 步骤1：加载项目列表
  loadProjectList() {
    const token = wx.getStorageSync('token');
    this.setData({ loadingProjects: true });

    wx.request({
      url: 'http://localhost:8000/projects/',
      method: 'GET',
      header: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      success: (res) => {
        if (res.data.code === 200 || res.statusCode === 200) {
          const projectList = res.data.data || res.data;
          this.setData({
            projectList: projectList,
            selectedProjectIndex: 0, // 确保默认选中第一个
            selectedProjectId: projectList.length > 0 ? projectList[0].id : null,
            selectedProjectName: projectList.length > 0 ? projectList[0].name : '',
            loadingProjects: false
          });
        } else {
          wx.showToast({ title: '项目列表获取失败', icon: 'none' });
          this.setData({ loadingProjects: false });
        }
      },
      fail: () => {
        wx.showToast({ title: '加载项目失败，请检查网络', icon: 'none' });
        this.setData({ loadingProjects: false });
      }
    });
  },

  // 步骤1：项目选择器变更（重置后续步骤数据）
  onProjectChange(e) {
    const index = e.detail.value;
    const projectList = this.data.projectList;
    if (projectList.length === 0) return;

    const project = projectList[index];
    this.setData({
      selectedProjectIndex: index,
      selectedProjectId: project.id,
      selectedProjectName: project.name,
      // 重置后续步骤数据
      memberList: [],
      filteredMemberList: [],
      selectedMemberIds: [],
      selectedMembers: [],
      selectedMemberMap: {}, // 重置成员映射
      isSelectAllMembers: false,
      selectedTypeIndex: 0,
      guidelineGroups: [],
      selectedGuidelineIds: [],
      selectedGuidelines: [],
      selectedGuidelineMap: {}, // 重置须知映射
      isSelectAllGuidelines: false
    });
  },

  // 步骤2：加载项目人员列表（规范ID类型）
  loadMemberList() {
    const { selectedProjectId } = this.data;

    if (!selectedProjectId) {
      wx.showToast({ title: '请先选择项目', icon: 'none' });
      return;
    }

    const token = wx.getStorageSync('token');
    this.setData({ loadingMembers: true });

    wx.request({
      url: `http://localhost:8000/projects/${selectedProjectId}/team/`,
      method: 'GET',
      header: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      success: (res) => {
        console.log('后端返回人员数据：', res.data.data);
        console.log('人员数量：', res.data.data ? res.data.data.length : 0);

        if (res.data.code === 200 || res.statusCode === 200) {
          // 核心：将所有 item.id 转换为 Number 类型
          const rawList = res.data.data || [];
          const memberList = rawList.map(item => ({ ...item, id: Number(item.id) }));

          this.setData({
            memberList: memberList,
            filteredMemberList: memberList,
            loadingMembers: false,
            currentStep: 2 // 核心修改：数据加载完成后再切换到步骤2
          }, () => {
            // 初始化 map after loading members, in case selectedMemberIds already has values (e.g., from previous step)
            this.updateSelectedMemberMap(this.data.selectedMemberIds);
          });
        } else {
          wx.showToast({ title: '人员列表获取失败', icon: 'none' });
          this.setData({ loadingMembers: false });
        }
      },
      fail: () => {
        wx.showToast({ title: '加载人员失败，请检查网络', icon: 'none' });
        this.setData({ loadingMembers: false });
      }
    });
  },

  // 步骤2：员工类型筛选变更
  onTypeChange(e) {
    const selectedTypeIndex = e.detail.value;
    const { memberList } = this.data;

    const filteredMemberList = memberList;
    this.setData({
      selectedTypeIndex,
      filteredMemberList,
      selectedMemberIds: [],
      selectedMembers: [],
      selectedMemberMap: {}, // 重置成员映射
      isSelectAllMembers: false
    });
  },

  // 步骤2：切换人员选择（规范ID类型，并更新映射）
  toggleSelectMember(e) {
    const userId = Number(e.currentTarget.dataset.userid); // 确保从 dataset 获取的 ID 也是数字

    const newSelected = [...(this.data.selectedMemberIds || [])];
    const idx = newSelected.indexOf(userId);
    if (idx > -1) {
      newSelected.splice(idx, 1);
    } else {
      newSelected.push(userId);
    }

    const selectedMembers = this.data.filteredMemberList.filter(item => newSelected.indexOf(item.id) > -1);

    this.setData({
      selectedMemberIds: newSelected,
      selectedMembers: selectedMembers,
      isSelectAllMembers: newSelected.length === this.data.filteredMemberList.length
    }, () => {
      this.updateSelectedMemberMap(this.data.selectedMemberIds); // 更新成员选择映射
    });
  },

  // 步骤2：人员全选/取消全选（规范ID类型，并更新映射）
  toggleSelectAllMembers() {
    const { filteredMemberList, isSelectAllMembers } = this.data;
    if (filteredMemberList.length === 0) {
      wx.showToast({ title: '暂无人员可选择', icon: 'none' });
      return;
    }

    let selectedMemberIds = [];
    let selectedMembers = [];

    if (!isSelectAllMembers) {
      // 后端返回的item.id是数字，直接存入数组
      selectedMemberIds = filteredMemberList.map(item => item.id);
      selectedMembers = [...filteredMemberList];
    }

    this.setData({
      selectedMemberIds: selectedMemberIds,
      selectedMembers: selectedMembers,
      isSelectAllMembers: !isSelectAllMembers
    }, () => {
      this.updateSelectedMemberMap(this.data.selectedMemberIds); // 更新成员映射
    });
  },

  // 步骤3：加载项目安全须知（规范ID类型）
  loadGuidelineList() {
    const { selectedProjectId } = this.data;
    if (!selectedProjectId) {
      wx.showToast({ title: '请先选择项目', icon: 'none' });
      return;
    }

    const token = wx.getStorageSync('token');
    this.setData({ loadingGuidelines: true });

    wx.request({
      url: `http://localhost:8000/api/safety-guidelines/?project_id=${selectedProjectId}`,
      method: 'GET',
      header: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      success: (res) => {
        if (res.data.code === 200 || res.statusCode === 200) {
          // 核心：将所有 guideline.id 转换为 Number 类型
          const rawGuidelines = res.data.data || res.data;
          const guidelines = rawGuidelines.map(g => ({ ...g, id: Number(g.id) }));

          // 按类型分组并过滤空分组
          const guidelineGroups = [
            { type: 'RI', list: guidelines.filter(g => g.type === 'RI') },
            { type: 'RS', list: guidelines.filter(g => g.type === 'RS') },
            { type: 'CS', list: guidelines.filter(g => g.type === 'CS') },
            { type: 'SH18', list: guidelines.filter(g => g.type === 'SH18') }
          ].filter(group => group.list.length > 0);

          this.setData({
            guidelineGroups: guidelineGroups,
            loadingGuidelines: false,
            currentStep: 3 // 核心修改：数据加载完成后再切换到步骤3
          }, () => {
            this.updateSelectedGuidelineMap(this.data.selectedGuidelineIds); // 更新须知映射
          });
        } else {
          wx.showToast({ title: '安全须知列表获取失败', icon: 'none' });
          this.setData({ loadingGuidelines: false });
        }
      },
      fail: () => {
        wx.showToast({ title: '加载安全须知失败，请检查网络', icon: 'none' });
        this.setData({ loadingGuidelines: false });
      }
    });
  },

  // 步骤3：切换须知选择（更新映射）
  toggleSelectGuideline(e) {
    const guideId = Number(e.currentTarget.dataset.guideid); // 同步转为数字类型
    const { selectedGuidelineIds, guidelineGroups } = this.data;
    const newSelectedIds = [...selectedGuidelineIds];

    if (newSelectedIds.indexOf(guideId) > -1) {
      newSelectedIds.splice(newSelectedIds.indexOf(guideId), 1);
    } else {
      newSelectedIds.push(guideId);
    }

    const allGuidelines = guidelineGroups.reduce((acc, group) => [...acc, ...group.list], []);
    const selectedGuidelines = allGuidelines.filter(g => newSelectedIds.indexOf(g.id) > -1);

    this.setData({
      selectedGuidelineIds: newSelectedIds,
      selectedGuidelines: selectedGuidelines,
      isSelectAllGuidelines: newSelectedIds.length === allGuidelines.length
    }, () => {
      this.updateSelectedGuidelineMap(this.data.selectedGuidelineIds); // 更新须知映射
    });
  },

  // 步骤3：须知全选/取消全选（更新映射）
  toggleSelectAllGuidelines() {
    const { guidelineGroups, isSelectAllGuidelines } = this.data;
    const allGuidelines = guidelineGroups.reduce((acc, group) => [...acc, ...group.list], []);
    if (allGuidelines.length === 0) {
      wx.showToast({ title: '暂无安全须知可选择', icon: 'none' });
      return;
    }

    let selectedGuidelineIds = [];
    let selectedGuidelines = [];

    if (!isSelectAllGuidelines) {
      selectedGuidelineIds = allGuidelines.map(g => g.id);
      selectedGuidelines = [...allGuidelines];
    }

    this.setData({
      selectedGuidelineIds: selectedGuidelineIds,
      selectedGuidelines: selectedGuidelines,
      isSelectAllGuidelines: !isSelectAllGuidelines
    }, () => {
      this.updateSelectedGuidelineMap(this.data.selectedGuidelineIds); // 更新须知映射
    });
  },

  // 步骤4：切换人员详情展开/收起
  toggleMemberDetail() {
    this.setData({ showMemberDetail: !this.data.showMemberDetail });
  },

  // 步骤4：切换须知详情展开/收起
  toggleGuidelineDetail() {
    this.setData({ showGuidelineDetail: !this.data.showGuidelineDetail });
  },

  // 步骤4：有效期选择变更
  onValidityChange(e) {
    this.setData({ selectedValidityIndex: e.detail.value });
  },

  // 步骤控制：下一步（仅触发数据加载，切换逻辑在加载成功后）
  nextStep() {
    const { currentStep } = this.data;

    if (currentStep === 1) {
      this.loadMemberList(); // 触发加载人员，切换步骤在loadMemberList的success中
    } else if (currentStep === 2) {
      this.loadGuidelineList(); // 触发加载须知，切换步骤在loadGuidelineList的success中
    } else if (currentStep === 3) {
      this.setData({ currentStep: currentStep + 1 }); // 步骤3到4直接切换
    }
  },

  // 步骤控制：上一步
  prevStep() {
    this.setData({ currentStep: this.data.currentStep - 1 });
  },

  // 按钮禁用判断
  isBtnDisabled() {
    const { currentStep, selectedProjectId, selectedMemberIds, selectedGuidelineIds } = this.data;

    if (currentStep === 1) {
      return !selectedProjectId;
    } else if (currentStep === 2) {
      return selectedMemberIds.length === 0;
    } else if (currentStep === 3) {
      return selectedGuidelineIds.length === 0;
    }
    return false;
  },

  // 提交匹配（selectedMemberIds为数字类型，与后端接口兼容）
  submitMatch() {
    const {
      selectedProjectId,
      selectedMemberIds,
      selectedGuidelineIds,
      selectedValidityIndex
    } = this.data;

    if (!selectedProjectId || selectedMemberIds.length === 0 || selectedGuidelineIds.length === 0) {
      wx.showToast({ title: '请完善项目、人员、安全须知选择', icon: 'none' });
      return;
    }

    const validityMap = { 0: 24, 1: 48, 2: 72, 3: 0 };
    const validHours = validityMap[selectedValidityIndex];

    const submitData = {
      project_id: selectedProjectId,
      user_ids: selectedMemberIds, // 数字类型ID，符合后端接口要求
      guideline_ids: selectedGuidelineIds,
      valid_hours: validHours
    };

    const token = wx.getStorageSync('token');
    this.setData({ submitting: true });

    wx.request({
      url: 'http://localhost:8000/api/safety-guidelines/match/',
      method: 'POST',
      header: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      data: submitData,
      success: (res) => {
        this.setData({ submitting: false });
        if (res.data.code === 200 || res.statusCode === 201) {
          wx.showToast({ title: '匹配成功，已发送通知' });
          setTimeout(() => wx.navigateBack(), 1500);
        } else {
          wx.showToast({ title: res.data.message || '提交失败', icon: 'none' });
        }
      },
      fail: () => {
        this.setData({ submitting: false });
        wx.showToast({ title: '网络错误，提交失败', icon: 'none' });
      }
    });
  },

  // 返回上一页
  navigateBack() {
    wx.navigateBack();
  },

  // 辅助函数：获取安全须知类型名称
  getTypeName(type) {
    const typeMap = {
      'RI': 'RI-通用安全须知',
      'RS': 'RS-供应商安全须知',
      'CS': 'CS-施工安全须知',
      'SH18': 'SH18-特殊作业安全须知'
    };
    return typeMap[type] || type;
  }
});