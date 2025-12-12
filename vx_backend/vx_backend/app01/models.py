from django.db import models
from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.utils import timezone


# 公司表（仅保留必要字段）
class Company(models.Model):
    company_name = models.CharField(max_length=100, verbose_name="公司名称")
    contact_phone = models.CharField(max_length=20, blank=True, null=True, verbose_name="联系电话")
    create_time = models.DateTimeField(auto_now_add=True, verbose_name="创建时间")

    class Meta:
        verbose_name = "分包商公司"
        verbose_name_plural = verbose_name

    def __str__(self):
        return self.company_name


# 核心用户表（所有角色共用）
class User(AbstractUser):
    ROLE_CHOICES = (
        (1, '项目经理'),
        (2, 'EHS专员'),
        (3, '分包商负责人'),
        (4, '分包商员工'),
    )

    phone = models.CharField(max_length=20, unique=True, verbose_name="手机号")
    role = models.SmallIntegerField(choices=ROLE_CHOICES, verbose_name="角色类型")
    company = models.ForeignKey(
        Company,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="users",
        verbose_name="所属公司"
    )
    status = models.SmallIntegerField(default=1, verbose_name="账号状态")

    # 新增头像 URL 字段（开发阶段存储本地路径，如 "/images/avatars/avatar1.png"）
    avatar = models.CharField(
        max_length=255,
        blank=True,
        null=True,
        verbose_name="头像URL"
    )

    USERNAME_FIELD = 'username'
    REQUIRED_FIELDS = ['phone']

    class Meta:
        verbose_name = "用户表"
        verbose_name_plural = verbose_name

    def __str__(self):
        return f"{self.username}（{self.get_role_display()}）"


class OperationRecord(models.Model):
    """操作记录表（移除IP字段，强制记录操作人）"""

    # 操作类型（细分权限相关操作）
    OPERATION_TYPE_CHOICES = [
        ('CREATE', '创建账号'),
        ('UPDATE_INFO', '更新基本信息'),
        ('UPDATE_ROLE', '变更角色'),
        ('UPDATE_STATUS', '变更账号状态'),
        ('RESET_PASSWORD', '重置密码'),
        ('UPDATE_COMPANY', '变更所属公司'),
    ]

    # 被操作的用户（target_user）
    target_user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='operation_records',
        verbose_name='被操作用户'
    )

    # 操作人（operator）：非空，必须是登录用户
    operator = models.ForeignKey(
        User,
        on_delete=models.PROTECT,  # 操作人账号不允许删除（确保记录完整）
        related_name='executed_operations',
        verbose_name='操作人',
        null=False,  # 强制非空
        blank=False
    )

    operation_type = models.CharField(
        max_length=20,
        choices=OPERATION_TYPE_CHOICES,
        verbose_name='操作类型'
    )

    content = models.TextField(verbose_name='操作详情')
    operation_time = models.DateTimeField(default=timezone.now, verbose_name='操作时间')

    class Meta:
        verbose_name = '操作记录'
        verbose_name_plural = '操作记录'
        ordering = ['-operation_time']
        indexes = [
            models.Index(fields=['target_user', '-operation_time']),
            models.Index(fields=['operator']),
        ]

    def clean(self):
        """模型级验证：确保操作人权限高于被操作用户"""
        # 权限等级：1（项目经理）> 2（EHS专员）> 3（分包商负责人）> 4（分包商员工）
        permission_level = {1: 4, 2: 3, 3: 2, 4: 1}  # 数值越高权限越大

        # 验证操作人权限 > 被操作用户权限
        if permission_level[self.operator.role] <= permission_level[self.target_user.role]:
            raise ValidationError(
                f"操作人（{self.operator.get_role_display()}）权限不足，无法操作{self.target_user.get_role_display()}")

    def save(self, *args, **kwargs):
        """保存前强制验证权限"""
        self.full_clean()  # 触发clean()中的权限验证
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.operator.username}（{self.operator.get_role_display()}）操作了{self.target_user.username}（{self.target_user.get_role_display()}）"


class Project(models.Model):
    # 项目状态（与详情页展示的状态标签对应）
    STATUS_CHOICES = [
        (0, '未启动'),  # 创建后未开始
        (1, '进行中'),  # 已开始但未结束
        (2, '已终止'),  # 中途终止
        (3, '已完成'),  # 正常结束
        (4, '待验收'),
    ]

    # 核心字段：项目基本信息
    name = models.CharField(max_length=200, verbose_name="项目名称")
    code = models.CharField(
        max_length=50,
        unique=True,
        verbose_name="项目编号",
        help_text="建议格式：XM+年份+序号（如 XM2024001）"
    )

    # 关联字段：分包商信息（对应公司表）
    subcontractor = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,  # 项目关联的公司不允许删除（避免数据丢失）
        related_name="projects",  # 便于通过公司查询其所有项目
        verbose_name="分包商公司"
    )

    # 分包商负责人（关联用户表，限定为分包商负责人角色）
    subcontractor_leader = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="led_projects",
        limit_choices_to={"role": 3},  # 仅允许选择角色为「3=分包商负责人」的用户
        verbose_name="分包商负责人"
    )

    # 项目详情字段（与界面需求一一对应）
    checkin_location = models.CharField(
        max_length=500,
        blank=True,
        null=True,
        verbose_name="签到位置"
    )
    start_date = models.DateField(verbose_name="项目起始日期")
    end_date = models.DateField(
        null=True,
        blank=True,
        verbose_name="项目结束日期",
        help_text="项目完成或终止后填写"
    )
    status = models.SmallIntegerField(
        choices=STATUS_CHOICES,
        default=0,  # 新建项目默认「未启动」
        verbose_name="项目状态"
    )

    # 系统自动记录字段
    create_time = models.DateTimeField(
        default=timezone.now,
        verbose_name="项目创建日期"
    )
    creator = models.ForeignKey(
        User,
        on_delete=models.PROTECT,  # 保护创建人记录不被删除
        related_name="created_projects",
        verbose_name="创建人"
    )

    lat = models.FloatField(
        null=True,
        blank=True,
        verbose_name="项目纬度",
        help_text="格式：如 39.9088（保留6位小数，用于签到位置验证）"
    )
    lng = models.FloatField(
        null=True,
        blank=True,
        verbose_name="项目经度",
        help_text="格式：如 116.3974（保留6位小数，用于签到位置验证）"
    )

    # 签到时间段设置
    checkin_start_time = models.TimeField(
        null=True,
        blank=True,
        verbose_name="签到开始时间",
        help_text="如：08:00，在此时间之后才能签到"
    )
    checkin_end_time = models.TimeField(
        null=True,
        blank=True,
        verbose_name="签到结束时间",
        help_text="如：09:30，在此时间之前才能签到"
    )

    # 逻辑删除（避免误删项目数据）
    is_deleted = models.BooleanField(default=False, verbose_name="是否删除")

    class Meta:
        verbose_name = "项目表"
        verbose_name_plural = "项目表"
        ordering = ["-create_time"]  # 默认按创建时间倒序
        indexes = [
            models.Index(fields=["code"]),  # 项目编号索引（查询常用）
            models.Index(fields=["status"]),  # 状态索引（筛选常用）
            models.Index(fields=["subcontractor"]),  # 分包商索引（按公司筛选项目）
        ]

    def __str__(self):
        return f"{self.name}（{self.code}）"

    def clean(self):
        """模型级验证：确保业务逻辑正确"""
        # 1. 结束日期不能早于起始日期
        if self.end_date and self.start_date and self.end_date < self.start_date:
            raise ValidationError("项目结束日期不能早于起始日期")

        # 2. 状态为「已完成/已终止」时必须填写结束日期
        if self.status in [2, 3] and not self.end_date:
            raise ValidationError("项目终止或完成时，必须填写结束日期")

        # 3. 签到时间段验证
        if self.checkin_start_time and self.checkin_end_time:
            if self.checkin_start_time >= self.checkin_end_time:
                raise ValidationError("签到开始时间不能晚于或等于签到结束时间")

        # 4. 如果设置了签到结束时间，建议不要超过12:00
        if self.checkin_end_time and self.checkin_end_time.hour > 12:
            # 这里只是警告，不强制阻止
            pass

    def save(self, *args, **kwargs):
        """保存前触发验证，确保数据合法性"""
        self.full_clean()  # 调用clean()验证
        super().save(*args, **kwargs)


class ProjectTeamMember(models.Model):
    """项目团队成员关联表"""

    # 核心关联字段
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name='team_members',
        verbose_name="项目"
    )
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='project_memberships',
        verbose_name="团队成员"
    )

    # 项目参与状态
    MEMBER_STATUS_CHOICES = [
        ('active', '在职'),
        ('inactive', '离职'),
        ('suspended', '暂停'),
    ]
    status = models.CharField(
        max_length=20,
        choices=MEMBER_STATUS_CHOICES,
        default='active',
        verbose_name="参与状态"
    )

    # 在项目中的具体角色（可能与系统角色不同）
    project_role = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        verbose_name="项目中的角色",
        help_text="如：现场负责人、安全员、技术员、质检员等"
    )

    # 时间相关字段
    join_date = models.DateField(
        default=timezone.now,
        verbose_name="加入项目日期"
    )
    leave_date = models.DateField(
        null=True,
        blank=True,
        verbose_name="离开项目日期"
    )

    # 权限相关字段
    can_checkin = models.BooleanField(
        default=True,
        verbose_name="是否可以签到"
    )
    can_view_reports = models.BooleanField(
        default=False,
        verbose_name="是否可以查看报告"
    )

    # 备注信息
    remarks = models.TextField(
        blank=True,
        null=True,
        verbose_name="备注",
        help_text="添加成员时的备注信息"
    )

    # 系统记录字段
    created_at = models.DateTimeField(
        auto_now_add=True,
        verbose_name="创建时间"
    )
    updated_at = models.DateTimeField(
        auto_now=True,
        verbose_name="更新时间"
    )
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='added_team_members',
        verbose_name="添加人"
    )

    class Meta:
        # 确保同一用户在同一项目中只有一条记录
        unique_together = ['project', 'user']
        verbose_name = "项目团队成员"
        verbose_name_plural = "项目团队成员"
        ordering = ['join_date', 'user__role']

        # 数据库索引优化
        indexes = [
            models.Index(fields=['project', 'status']),
            models.Index(fields=['user', 'status']),
            models.Index(fields=['join_date']),
            models.Index(fields=['status']),
        ]

    def clean(self):
        """模型级验证"""
        # 1. 离开日期不能早于加入日期
        if self.leave_date and self.join_date and self.leave_date < self.join_date:
            raise ValidationError("离开日期不能早于加入日期")

        # 2. 如果状态是离职，必须有离开日期
        if self.status == 'inactive' and not self.leave_date:
            raise ValidationError("状态为离职时，必须填写离开日期")

        # 3. 🔄 修改验证用户是否可以加入该项目的逻辑
        if self.user and self.project:
            # 项目经理和EHS专员可以加入任何项目
            if self.user.role in [1, 2]:
                pass
            # 分包商用户只能加入自己公司的项目
            elif self.user.role in [3, 4]:
                # 🔄 改进比较逻辑，处理数据类型和None值
                user_company_id = self.user.company_id
                project_subcontractor_id = self.project.subcontractor_id

                print(f"验证用户公司权限:")
                print(f"  用户: {self.user.username}")
                print(f"  用户公司ID: {user_company_id} (类型: {type(user_company_id)})")
                print(f"  项目分包商ID: {project_subcontractor_id} (类型: {type(project_subcontractor_id)})")
                print(f"  用户公司: {self.user.company}")
                print(f"  项目分包商: {self.project.subcontractor}")

                # 检查是否有None值
                if user_company_id is None or project_subcontractor_id is None:
                    raise ValidationError("用户公司或项目分包商信息不完整")

                # 🔄 确保类型一致后再比较
                if int(user_company_id) != int(project_subcontractor_id):
                    raise ValidationError(
                        f"分包商用户只能加入自己公司的项目。"
                        f"用户公司ID：{user_company_id}，项目分包商ID：{project_subcontractor_id}"
                    )

    def save(self, *args, **kwargs):
        """保存前验证"""
        # 如果状态变为离职且没有离开日期，自动设置为今天
        if self.status == 'inactive' and not self.leave_date:
            self.leave_date = timezone.now().date()

        # 如果状态变为在职，清除离开日期
        if self.status == 'active':
            self.leave_date = None

        self.full_clean()  # 触发clean()验证
        super().save(*args, **kwargs)

    def __str__(self):
        role_info = f"({self.project_role})" if self.project_role else ""
        return f"{self.project.name} - {self.user.username}{role_info}"

    @property
    def is_active(self):
        """判断成员是否处于活跃状态"""
        return self.status == 'active'

    @property
    def days_in_project(self):
        """计算在项目中的天数"""
        end_date = self.leave_date or timezone.now().date()
        return (end_date - self.join_date).days

    def deactivate(self, operator=None):
        """设置成员为离职状态"""
        self.status = 'inactive'
        self.leave_date = timezone.now().date()
        if operator:
            # 可以记录操作人信息到备注中
            operation_info = f"\n由{operator.username}于{timezone.now().strftime('%Y-%m-%d %H:%M')}移除"
            self.remarks = (self.remarks or '') + operation_info
        self.save()

    def reactivate(self, operator=None):
        """重新激活成员"""
        self.status = 'active'
        self.leave_date = None
        if operator:
            operation_info = f"\n由{operator.username}于{timezone.now().strftime('%Y-%m-%d %H:%M')}重新添加"
            self.remarks = (self.remarks or '') + operation_info
        self.save()


class CheckinRecord(models.Model):
    """
    签到记录表：完整记录用户的每次签到行为
    核心功能：关联用户与项目、存储位置信息、标记有效性、支持迟到判断
    方案一优化：新增 checkin_date 字段，解决 unique_together 语法限制
    """
    # 1. 核心关联字段（与现有业务模型绑定）
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='checkin_records',  # 便于通过用户查询所有签到记录：user.checkin_records.all()
        verbose_name='签到用户'
    )
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name='checkin_records',  # 便于通过项目查询所有签到记录：project.checkin_records.all()
        verbose_name='所属项目'
    )

    # 2. 签到状态与时间（细化状态，支持“正常/迟到/无效”等场景）
    CHECKIN_STATUS_CHOICES = [
        ('normal', '正常签到'),
        ('late', '迟到签到'),
        ('invalid', '无效签到'),  # 如超出范围、重复签到等
    ]
    checkin_status = models.CharField(
        max_length=20,
        choices=CHECKIN_STATUS_CHOICES,
        default='invalid',  # 默认无效，验证通过后改为正常/迟到
        verbose_name='签到状态'
    )
    checkin_time = models.DateTimeField(
        default=timezone.now,
        verbose_name='签到时间'  # 精确到时分秒的完整时间
    )
    # 新增：签到日期（单独字段，用于 unique_together 约束，解决语法限制）
    checkin_date = models.DateField(
        verbose_name='签到日期',
        help_text='自动从 checkin_time 提取，无需手动填写'
    )

    # 3. 地理位置核心信息（支撑位置验证与后续回溯）
    latitude = models.FloatField(
        verbose_name='签到纬度',
        help_text='GCJ02坐标系（火星坐标，与腾讯地图一致）'
    )
    longitude = models.FloatField(
        verbose_name='签到经度',
        help_text='GCJ02坐标系（火星坐标，与腾讯地图一致）'
    )
    address = models.CharField(
        max_length=500,
        blank=True,
        null=True,
        verbose_name='签到地址',
        help_text='通过逆地址解析生成的具体地址（如：北京市朝阳区XX路）'
    )

    # 4. 验证辅助字段（提升可追溯性，便于问题排查）
    distance = models.IntegerField(
        blank=True,
        null=True,
        verbose_name='与项目签到点的距离（米）'
    )
    project_checkin_lat = models.FloatField(
        blank=True,
        null=True,
        verbose_name='项目签到点纬度',
        help_text='签到时使用的项目基准纬度（避免后续项目地址变更影响历史记录）'
    )
    project_checkin_lng = models.FloatField(
        blank=True,
        null=True,
        verbose_name='项目签到点经度',
        help_text='签到时使用的项目基准经度（避免后续项目地址变更影响历史记录）'
    )

    # 5. 备注与系统字段
    remarks = models.TextField(
        blank=True,
        null=True,
        verbose_name='备注',
        help_text='如：迟到原因、无效原因（超出范围500米）、异常说明等'
    )
    create_time = models.DateTimeField(
        auto_now_add=True,
        verbose_name='记录创建时间'
    )

    class Meta:
        verbose_name = '签到记录'
        verbose_name_plural = '签到记录'
        ordering = ['-checkin_time']  # 默认按签到时间倒序排列（最新的在前面）
        # 关键索引：优化高频查询场景
        indexes = [
            models.Index(fields=['user', 'checkin_time']),  # 用户签到历史查询
            models.Index(fields=['project', 'checkin_time']),  # 项目签到统计查询
            models.Index(fields=['checkin_status', 'checkin_time']),  # 按状态筛选签到记录
            models.Index(fields=['checkin_date']),  # 按日期筛选签到记录（新增，优化查询）
        ]
        # 修复：用 checkin_date 替代 checkin_time__date，实现“同一用户同一项目同一天仅1次签到”
        unique_together = [
            ['user', 'project', 'checkin_date']
        ]

    def __str__(self):
        """便于后台管理界面查看记录摘要"""
        status_map = {'normal': '正常', 'late': '迟到', 'invalid': '无效'}
        status_cn = status_map[self.checkin_status]
        return f"{self.user.username} | {self.project.name} | {status_cn} | {self.checkin_date} {self.checkin_time.strftime('%H:%M')}"

    def clean(self):
        """模型级数据验证（确保核心字段合法性）"""
        # 1. 校验经纬度范围（GCJ02坐标系的大致范围，避免无效值）
        if not (-90 <= self.latitude <= 90):
            raise ValidationError(f"纬度 {self.latitude} 超出合法范围（-90~90）")
        if not (-180 <= self.longitude <= 180):
            raise ValidationError(f"经度 {self.longitude} 超出合法范围（-180~180）")

        # 2. 若状态为“迟到”，建议补充备注（可选，根据业务严格程度调整）
        if self.checkin_status == 'late' and not self.remarks:
            self.remarks = '未填写迟到原因'

    def save(self, *args, **kwargs):
        """保存前自动处理 checkin_date，确保数据一致性"""
        # 自动从 checkin_time 提取日期（无需前端传递，避免人为填写错误）
        if not self.checkin_date:
            self.checkin_date = self.checkin_time.date()

        # 执行数据验证
        self.full_clean()

        # 保存记录
        super().save(*args, **kwargs)


"""安全须知"""


class SafetyGuideline(models.Model):
    """安全须知主表（对应原safety_guidelines）"""
    # 状态选项（替代原枚举类GuidelineStatusEnum）
    project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,  # 项目删除后，安全须知的 project 字段设为 null
        null=True,  # 允许字段为空
        related_name="safety_guidelines"
    )

    STATUS_CHOICES = [
        ('draft', '草稿'),
        ('active', '生效'),
        ('inactive', '下架'),
    ]

    # 类别选项（RI-通用/RS-供应商/CS-施工/SH18-特殊作业）
    TYPE_CHOICES = [
        ('RI', 'RI'),
        ('RS', 'RS'),
        ('CS', 'CS'),
        ('SH18', 'SH18'),
    ]

    title = models.CharField(max_length=100, verbose_name="安全须知标题")
    type = models.CharField(max_length=10, choices=TYPE_CHOICES, verbose_name="类别")
    version = models.CharField(max_length=20, default="V1.0", verbose_name="版本号")
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='draft',
        verbose_name="状态"
    )
    # 关联Django自带的用户表（创建者）
    creator = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="created_guidelines",
        verbose_name="创建者"
    )
    read_count = models.IntegerField(default=0, verbose_name="总阅读次数")
    confirm_count = models.IntegerField(default=0, verbose_name="总确认次数")
    is_deleted = models.BooleanField(default=False, verbose_name="软删除标记")
    create_time = models.DateTimeField(default=timezone.now, verbose_name="创建时间")
    update_time = models.DateTimeField(auto_now=True, verbose_name="更新时间")  # 自动更新

    class Meta:
        verbose_name = "安全须知"
        verbose_name_plural = "安全须知"
        # 索引（与原数据库设计一致）
        indexes = [
            models.Index(fields=['creator']),
            models.Index(fields=['type', 'status']),
            models.Index(fields=['create_time']),
        ]

    def __str__(self):
        return f"{self.title}（{self.version}）"


class SafetyClause(models.Model):
    """安全须知条款表（对应原safety_clauses）"""
    guideline = models.ForeignKey(
        SafetyGuideline,
        on_delete=models.CASCADE,  # 主表删除，子表同步删除
        related_name="clauses",  # 反向查询：guideline.clauses 可获取所有条款
        verbose_name="关联安全须知"
    )
    clause_no = models.IntegerField(verbose_name="条款编号（1、2、3...）")
    content = models.TextField(verbose_name="条款纯文本内容")
    is_required = models.BooleanField(default=False, verbose_name="是否必选条款")
    is_deleted = models.BooleanField(default=False, verbose_name="软删除标记")
    create_time = models.DateTimeField(default=timezone.now, verbose_name="创建时间")
    update_time = models.DateTimeField(auto_now=True, verbose_name="更新时间")

    class Meta:
        verbose_name = "安全条款"
        verbose_name_plural = "安全条款"
        # 唯一约束：同一安全须知内条款编号不能重复
        unique_together = ('guideline', 'clause_no')
        indexes = [models.Index(fields=['guideline'])]

    def __str__(self):
        return f"{self.guideline.title}第{self.clause_no}条"


class SafetyAttachment(models.Model):
    """安全须知附件表（对应原safety_attachments）"""
    guideline = models.ForeignKey(
        SafetyGuideline,
        on_delete=models.CASCADE,
        related_name="attachments",
        verbose_name="关联安全须知"
    )
    file_name = models.CharField(max_length=255, verbose_name="附件文件名")
    file_path = models.CharField(max_length=512, verbose_name="附件存储路径")  # 实际项目建议用FileField
    file_type = models.CharField(max_length=20, verbose_name="文件类型（pdf/word等）")
    file_size = models.IntegerField(default=0, verbose_name="文件大小（KB）")
    download_count = models.IntegerField(default=0, verbose_name="下载次数")
    is_deleted = models.BooleanField(default=False, verbose_name="软删除标记")
    upload_time = models.DateTimeField(default=timezone.now, verbose_name="上传时间")

    class Meta:
        verbose_name = "安全须知附件"
        verbose_name_plural = "安全须知附件"
        indexes = [models.Index(fields=['guideline'])]

    def __str__(self):
        return self.file_name


class UserGuidelineRelation(models.Model):
    """安全须知-用户关联表（支持重复确认）"""
    # 1. 新增：确认场景枚举（区分用户在哪个场景下确认）
    CONFIRM_SCENE_CHOICES = [
        ('workshop', '车间'),
        ('construction', '施工现场'),
        ('office', '办公区'),
        ('other', '其他场景'),
    ]

    # 原有字段保留，调整如下：
    guideline = models.ForeignKey(
        SafetyGuideline,
        on_delete=models.CASCADE,
        related_name="user_relations",
        verbose_name="关联安全须知"
    )
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="guideline_relations",
        verbose_name="关联用户"
    )

    # 2. 新增：确认场景（必选，记录每次确认的场景）
    confirm_scene = models.CharField(
        max_length=20,
        choices=CONFIRM_SCENE_CHOICES,
        default='other',
        verbose_name="确认场景"
    )
    # 3. 新增：确认地点（可选，记录具体地点，如“车间A区”“现场3号区域”）
    confirm_location = models.CharField(
        max_length=100,
        null=True,
        blank=True,
        verbose_name="确认地点"
    )
    # 4. 新增：确认有效期（可选，单位：小时，超过有效期需重新确认，如24小时）
    valid_hours = models.IntegerField(
        default=24,
        verbose_name="确认有效期（小时）"
    )
    # 5. 新增：有效期截止时间（自动计算，无需手动传）
    valid_until = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="有效期截止时间"
    )

    # 原有状态字段保留，新增“确认序号”区分同用户同须知的多条记录
    send_status = models.CharField(
        max_length=20,
        choices=[('pending', '待发送'), ('sent', '已发送'), ('failed', '发送失败')],
        default='sent',  # 重复确认时默认“已发送”
        verbose_name="发送状态"
    )
    read_status = models.CharField(
        max_length=20,
        choices=[('unread', '未读'), ('read', '已读')],
        default='read',  # 重复确认时默认“已读”
        verbose_name="阅读状态"
    )
    confirm_status = models.CharField(
        max_length=20,
        choices=[('unconfirmed', '未确认'), ('confirmed', '已确认')],
        default='confirmed',  # 重复确认时直接设为“已确认”
        verbose_name="确认状态"
    )

    # 时间字段调整：每次确认生成新时间
    read_time = models.DateTimeField(auto_now_add=True, verbose_name="阅读时间")
    confirm_time = models.DateTimeField(auto_now_add=True, verbose_name="确认时间")
    last_send_time = models.DateTimeField(auto_now_add=True, verbose_name="最后发送时间")

    # 新增：确认序号（同用户同须知的第N次确认，自动生成）
    confirm_sequence = models.IntegerField(default=1, verbose_name="确认序号（第N次）")

    is_deleted = models.BooleanField(default=False, verbose_name="软删除标记")
    create_time = models.DateTimeField(auto_now_add=True, verbose_name="记录创建时间")
    update_time = models.DateTimeField(auto_now=True, verbose_name="记录更新时间")

    class Meta:
        verbose_name = "用户-安全须知关联（支持重复确认）"
        verbose_name_plural = "用户-安全须知关联（支持重复确认）"
        # 关键：去掉原unique_together，新增复合索引（提升重复确认查询效率）
        indexes = [
            # 查“某用户某须知的所有确认记录”（按确认时间倒序）
            models.Index(fields=['user', 'guideline', '-confirm_time']),
            # 查“某场景下的确认记录”
            models.Index(fields=['confirm_scene', 'confirm_status']),
            # 查“有效期内/过期的确认记录”（核心：重复确认判断依赖此索引）
            models.Index(fields=['user', 'guideline', 'valid_until']),
        ]

    def __str__(self):
        return f"{self.user.username} - {self.guideline.title}（第{self.confirm_sequence}次确认）"

    # 重写save方法：自动处理3件事（无需手动调用）
    def save(self, *args, **kwargs):
        # 1. 自动计算“有效期截止时间”= 确认时间 + valid_hours小时
        if self.confirm_time:
            self.valid_until = timezone.now() + timezone.timedelta(hours=self.valid_hours)
        else:
            self.valid_until = timezone.now() + timezone.timedelta(hours=self.valid_hours)

        # 2. 自动生成“确认序号”= 同用户同须知的历史记录数 + 1
        if not self.pk:  # 仅新记录需要生成序号（编辑旧记录不重新计算）
            history_count = UserGuidelineRelation.objects.filter(
                user=self.user,
                guideline=self.guideline,
                is_deleted=False
            ).count()
            self.confirm_sequence = history_count + 1

        super().save(*args, **kwargs)