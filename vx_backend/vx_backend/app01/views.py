import json
import logging
from django.contrib.auth import authenticate
from django.contrib.auth.decorators import login_required, permission_required
from django.db import transaction
from django.http import JsonResponse
from django.views import View
from django.views.decorators.csrf import csrf_exempt
from django.contrib.auth import login as auth_login
from django.views.decorators.http import require_POST
from rest_framework import status
from rest_framework.response import Response
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework.permissions import IsAuthenticated
from rest_framework.decorators import api_view, permission_classes
from app01.models import Company, User, Project, ProjectTeamMember, CheckinRecord, UserGuidelineRelation
from django.contrib.auth.hashers import check_password
from rest_framework.views import APIView
from .models import User, OperationRecord
from django.core.exceptions import ValidationError
from django.utils import timezone
from django.shortcuts import get_object_or_404
from django.core.cache import cache
import pandas as pd
from .utils.map_service import TencentMapService
import traceback
logger = logging.getLogger(__name__)
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.db import transaction
from .models import (
    SafetyGuideline, SafetyClause, SafetyAttachment,
    User, Project, ProjectTeamMember
)
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django.conf import settings
from rest_framework import viewsets, status, serializers
from .models import (
    SafetyGuideline, SafetyClause, SafetyAttachment,
    User, Project, ProjectTeamMember
)
import os
from django.db.models import Q



# 生成用户的token
def get_tokens_for_user(user):
    refresh = RefreshToken.for_user(user)
    return {
        'refresh': str(refresh),
        'access': str(refresh.access_token),
    }


@csrf_exempt
def login(request):
    if request.method == "POST":
        print("接收的原始数据：", request.body)
        data = json.loads(request.body)
        print(data)
        username = data.get('username', '')
        password = data.get('password', '')
        print(username, password)

        user = authenticate(request, username=username, password=password)
        if user is not None:
            user.last_login = timezone.now()  # 设置当前时间
            user.save()  # 保存到数据库
            # 使用JWT认证，不再调用auth_login
            tokens = get_tokens_for_user(user)

            # 构造返回的用户信息
            user_info = {
                'id': user.id,
                'username': user.username,
                'phone': user.phone,
                'role': user.role,
                'company': {
                    'id': user.company.id if user.company else None,
                    'company_name': user.company.company_name if user.company else None,
                } if user.company else None
            }

            return JsonResponse({
                '登录结果': '成功',
                'tokens': tokens,
                'user_info': user_info
            })
        else:
            print("登录失败")
            return JsonResponse({'登录结果': '失败', '错误信息': '用户名或密码错误'}, status=401)


@csrf_exempt
def register(request):
    if request.method == "POST":
        try:
            # 解析 JSON 数据
            data = json.loads(request.body)
            print(data)
            logger.info(f"收到注册请求: {data}")

            # 获取表单数据
            username = data.get('username')
            phone = data.get('phone')
            password = data.get('password')
            role = data.get('role')
            company_id = int(data.get('company')) if data.get('company') else None

            # 表单验证
            errors = {}

            if not username:
                errors['username'] = '用户名不能为空'
            elif User.objects.filter(username=username).exists():
                errors['username'] = '用户名已存在'

            if not phone:
                errors['phone'] = '手机号不能为空'
            elif not phone.isdigit() or len(phone) != 11:
                errors['phone'] = '请输入有效的11位手机号'
            elif User.objects.filter(phone=phone).exists():
                errors['phone'] = '该手机号已注册'

            if not password or len(password) < 6:
                errors['password'] = '密码长度不能少于6位'

            # 确保 role 是整数类型
            try:
                role_value = int(role) if role else None
                if role_value not in dict(User.ROLE_CHOICES).keys():
                    errors['role'] = '请选择有效的角色类型'
            except (ValueError, TypeError):
                errors['role'] = '角色类型格式错误'

            if not company_id:
                errors['company'] = '请选择所属公司'
            else:
                try:
                    company = Company.objects.get(id=company_id)
                except Company.DoesNotExist:
                    errors['company'] = '所选公司不存在'

            # 如果有错误，返回详细错误信息
            if errors:
                logger.warning(f"注册验证失败: {errors}")
                return JsonResponse({
                    '注册结果': '失败',
                    'errors': errors
                }, status=400)

            # 原子性事务：确保用户和公司关联操作一致
            with transaction.atomic():
                # 获取或创建公司
                company, _ = Company.objects.get_or_create(id=company_id)

                # 创建用户
                user = User.objects.create_user(
                    username=username,
                    password=password,
                    phone=phone,
                    role=role_value,
                    company=company
                )

                logger.info(f"用户注册成功: ID={user.id}, 用户名={username}")

                # 注册成功后直接返回token，用户无需再次登录
                tokens = get_tokens_for_user(user)

                return JsonResponse({
                    '注册结果': '成功',
                    'message': '注册成功',
                    'tokens': tokens,
                    'user_info': {
                        'id': user.id,
                        'username': user.username,
                        'phone': user.phone,
                        'role': user.role,
                        'company': {
                            'id': company.id,
                            'company_name': company.company_name
                        }
                    }
                })

        except json.JSONDecodeError:
            logger.error("无效的 JSON 请求")
            return JsonResponse({
                '注册结果': '失败',
                'message': '无效的请求格式'
            }, status=400)

        except Exception as e:
            # 记录详细错误日志
            logger.error(f"用户注册失败: {str(e)}", exc_info=True)
            return JsonResponse({
                '注册结果': '失败',
                'message': '注册失败，请稍后重试'
            }, status=500)

    # 处理非 POST 请求
    else:
        return JsonResponse({
            'error': '仅支持 POST 请求',
            'message': '请通过微信小程序提交注册请求'
        }, status=405)


# 需要认证的接口示例
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def userinfo(request):
    # 获取当前认证的用户
    user = request.user
    print('我来获取用户信息')

    # 返回用户信息
    return JsonResponse({
        'id': user.id,
        'username': user.username,
        'phone': user.phone,
        'role': user.role,
        'avatar': user.avatar,
        'email': user.email,
        'last_login': user.last_login.strftime('%Y-%m-%d %H:%M:%S') if user.last_login else '从未登录',
        'company': {
            'id': user.company.id if user.company else None,
            'company_name': user.company.company_name if user.company else None,
            'contact_phone': user.company.contact_phone if user.company else None
        }
    })


# 刷新token的接口
@csrf_exempt
def refresh_token(request):
    if request.method == "POST":
        try:
            data = json.loads(request.body)
            refresh_token = data.get('refresh_token')

            if not refresh_token:
                return JsonResponse({'error': '缺少refresh_token'}, status=400)

            # 使用simplejwt的RefreshToken类来验证和刷新token
            token = RefreshToken(refresh_token)
            new_access_token = str(token.access_token)

            return JsonResponse({
                'access_token': new_access_token
            })

        except Exception as e:
            return JsonResponse({'error': '无效的refresh_token'}, status=401)

    return JsonResponse({'error': '仅支持POST请求'}, status=405)


@csrf_exempt
def subcontractor(request):
    if request.method == "GET":
        try:
            # 查询所有角色为3的用户，并关联查询公司信息
            subcontractors = User.objects.filter(role=3).select_related('company')

            # 构造返回数据
            results = []
            for user in subcontractors:
                results.append({
                    'id': user.id,
                    'username': user.username,
                    'phone': user.phone,
                    'email': user.email,
                    'status': user.status,
                    'role': user.role,
                    'avatar': user.avatar,
                    'last_login': user.last_login.strftime('%Y-%m-%d %H:%M:%S') if user.last_login else '从未登录',
                    'company': {
                        'id': user.company.id if user.company else None,
                        'company_name': user.company.company_name if user.company else None,
                        'contact_phone': user.company.contact_phone if user.company else None
                    },
                    'create_time': user.date_joined.strftime('%Y-%m-%d %H:%M:%S')
                })

            return JsonResponse({
                'code': 200,
                'message': '查询成功',
                'data': results
            })

        except Exception as e:
            logger.error(f"查询分包商列表失败: {str(e)}")
            return JsonResponse({
                'code': 500,
                'message': '服务器内部错误，请稍后重试'
            }, status=500)
    if request.method == "POST":
        respons = register(request)
        return respons


@csrf_exempt
def company(request):
    """返回所有公司的基本信息"""
    if request.method == "GET":
        try:
            # 查询所有公司
            companies = Company.objects.all()

            # 构造返回数据
            data = []
            for company in companies:
                data.append({
                    'id': company.id,
                    'company_name': company.company_name,
                    'contact_phone': company.contact_phone or '',
                    # 可根据需要添加其他字段
                })
            print(data)

            return JsonResponse({
                'code': 200,
                'message': '查询成功',
                'data': data
            })

        except Exception as e:
            logger.error(f"获取公司列表失败: {str(e)}")
            return JsonResponse({
                'code': 500,
                'message': '服务器内部错误'
            }, status=500)

    # 仅支持GET请求
    else:
        return JsonResponse({
            'code': 405,
            'message': '方法不允许'
        }, status=405)


# 更新用户信息（包含头像、基本信息、密码）
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def update_all(request):
    user = request.user  # 当前登录用户
    data = request.data  # 前端提交的 JSON 数据

    # ===== 1. 处理头像更新 =====
    if 'avatar' in data:
        # 直接保存前端传递的头像路径（开发阶段为本地路径，如 "/images/avatars/avatar3.png"）
        user.avatar = data['avatar']

    # ===== 2. 处理基本信息更新 =====
    # 用户名（非空验证前端已做，这里做简单处理）
    if 'username' in data and data['username'].strip():
        user.username = data['username'].strip()

    # 手机号（允许为空，前端已验证格式）
    if 'phone' in data:
        user.phone = data['phone'].strip() if data['phone'].strip() else ''

    # 邮箱（允许为空，前端已验证格式）
    if 'email' in data:
        user.email = data['email'].strip() if data['email'].strip() else ''

    # ===== 3. 处理密码更新 =====
    password_updated = False  # 标记密码是否更新
    if 'old_password' in data and 'new_password' in data:
        # 验证原密码是否正确
        if not check_password(data['old_password'], user.password):
            return Response({
                'code': 400,
                'message': '原密码不正确'
            }, status=400)

        # 验证新密码长度（前端已验证，后端二次校验）
        if len(data['new_password']) < 6 or len(data['new_password']) > 20:
            return Response({
                'code': 400,
                'message': '新密码长度必须为6-20位'
            }, status=400)

        # 更新密码（Django 会自动加密存储）
        user.set_password(data['new_password'])
        password_updated = True

    # 保存所有修改到数据库
    user.save()

    # ===== 4. 构建返回数据 =====
    response_data = {
        'code': 200,
        'message': '信息更新成功',
        'data': {
            'id': user.id,
            'username': user.username,
            'phone': user.phone,
            'email': user.email,
            'role': user.role,
            'role_name': user.get_role_display(),  # 角色中文名称
            'avatar': user.avatar,  # 返回头像路径（供前端显示）
            'company': {
                'id': user.company.id if user.company else None,
                'company_name': user.company.company_name if user.company else None
            } if user.company else None
        }
    }

    # 如果密码更新了，返回标记（前端据此判断是否需要重新登录）
    if password_updated:
        response_data['password_updated'] = True

    return Response(response_data)


class SubcontractorManagementView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, user_id):
        # 1. 获取目标用户（必须是分包商）
        try:
            target_user = User.objects.get(id=user_id, role__in=[3, 4])
        except User.DoesNotExist:
            return Response({"code": 404, "msg": "分包商不存在"}, status=404)

        # 2. 获取操作人并校验权限
        operator = request.user
        if operator.role >= target_user.role:
            return Response({"code": 403, "msg": "权限不足，无法操作"}, status=403)

        # 3. 根据不同操作类型执行相应逻辑
        action = request.data.get('action')

        # === 操作类型1：修改账号状态（禁用/启用） ===
        if action == 'update_status':
            new_status = request.data.get('status')
            if new_status not in [0, 1]:
                return Response({"code": 400, "msg": "状态值无效"}, status=400)

            # 修改核心字段：is_active（控制用户能否登录）
            target_user.is_active = new_status == 1  # 1=启用，对应 is_active=True
            target_user.status = new_status  # 保留自定义status字段（可选，用于业务展示）
            target_user.save()

            OperationRecord.objects.create(
                target_user=target_user,
                operator=operator,
                operation_type="UPDATE_STATUS",
                content=f"将账号状态从【{'启用' if target_user.is_active else '禁用'}】改为【{'启用' if new_status == 1 else '禁用'}】"
            )

            return Response({"code": 200, "msg": "状态更新成功"})

        # === 操作类型2：修改基本信息 ===
        elif action == 'update_info':
            # 允许修改的字段（根据需求调整）
            if 'username' in request.data:
                target_user.username = request.data['username'].strip()
            if 'phone' in request.data:
                target_user.phone = request.data['phone'].strip()
            if 'email' in request.data:
                target_user.email = request.data['email'].strip()
            if 'avatar' in request.data:
                target_user.avatar = request.data['avatar'].strip()

            target_user.save()

            OperationRecord.objects.create(
                target_user=target_user,
                operator=operator,
                operation_type="UPDATE_INFO",
                content=f"修改了分包商基本信息"
            )

            return Response({"code": 200, "msg": "信息更新成功"})

        # === 操作类型3：重置密码 ===
        elif action == 'reset_password':
            # 重置为默认密码
            default_password = "123456"
            target_user.set_password(default_password)
            target_user.save()

            OperationRecord.objects.create(
                target_user=target_user,
                operator=operator,
                operation_type="RESET_PASSWORD",
                content=f"重置了密码"
            )

            return Response({"code": 200, "msg": "密码已重置为默认值"})

        # 未知操作类型
        else:
            return Response({"code": 400, "msg": "未知操作类型"}, status=400)


class SubcontractorRecordsView(APIView):
    """
    获取指定分包商的操作记录
    URL: GET /subcontractors/{user_id}/records/
    功能：返回 user_id 对应的分包商（role=3/4）的所有操作记录
    """
    permission_classes = [IsAuthenticated]  # 必须登录才能访问

    def get(self, request, user_id):
        # 1. 验证被查询的用户是否为分包商（role=3/4）
        try:
            target_user = User.objects.get(id=user_id, role__in=[3, 4])
        except User.DoesNotExist:
            return Response(
                {"code": 404, "msg": "分包商不存在"},
                status=404
            )

        # 2. 查询该分包商的所有操作记录（按时间倒序，最新的在前）
        records = OperationRecord.objects.filter(
            target_user=target_user  # 只查询被操作为该分包商的记录
        ).order_by('-operation_time')  # 按操作时间倒序

        # 3. 构造返回数据（格式化记录信息）
        record_list = []
        for record in records:
            record_list.append({
                "id": record.id,
                "operator": {
                    "id": record.operator.id,
                    "username": record.operator.username,
                    "role": record.operator.role,
                    "role_name": record.operator.get_role_display()  # 如“项目经理”
                },
                "operation_type": record.operation_type,
                "operation_type_name": record.get_operation_type_display(),  # 如“变更账号状态”
                "content": record.content,  # 操作详情
                "operation_time": record.operation_time.strftime("%Y-%m-%d %H:%M:%S")  # 格式化时间
            })

        # 4. 返回结果
        return Response({
            "code": 200,
            "data": record_list  # 前端 operationRecords 接收的数据
        })


class CreateProjectView(APIView):
    permission_classes = [IsAuthenticated]  # 确保用户已通过认证

    def post(self, request):
        print("收到的请求头:", request.headers.get('Authorization'))
        print("Content-Type:", request.content_type)

        # 权限校验：仅允许角色1（项目经理）创建项目
        if request.user.role != 1:
            return Response({
                'code': 403,
                'msg': '只有项目经理可以创建项目'
            }, status=status.HTTP_403_FORBIDDEN)

        # 获取请求数据（DRF 统一使用 request.data）
        data = request.data

        # 1. 验证必填字段（保持原有逻辑，不新增必填项）
        required_fields = ['name', 'code', 'subcontractor', 'start_date']
        for field in required_fields:
            if not data.get(field):
                return Response({
                    'code': 400,
                    'msg': f'缺少必填字段: {field}'
                }, status=status.HTTP_400_BAD_REQUEST)

        # 2. 新增：处理经纬度参数（可选字段，校验有效性）
        project_lat = None
        project_lng = None

        # 若传递了 lat，校验是否为有效数字
        if data.get('lat') is not None:  # 注意用 is not None，避免 0.0 被误判
            try:
                project_lat = float(data['lat'])
                # 额外校验：纬度范围是 [-90, 90]，确保是真实经纬度
                if not (-90 <= project_lat <= 90):
                    return Response({
                        'code': 400,
                        'msg': '纬度值无效（需在 -90 到 90 之间）'
                    }, status=status.HTTP_400_BAD_REQUEST)
            except (ValueError, TypeError):
                return Response({
                    'code': 400,
                    'msg': '纬度必须是有效数字（如 39.9088）'
                }, status=status.HTTP_400_BAD_REQUEST)

        # 若传递了 lng，校验是否为有效数字
        if data.get('lng') is not None:
            try:
                project_lng = float(data['lng'])
                # 额外校验：经度范围是 [-180, 180]
                if not (-180 <= project_lng <= 180):
                    return Response({
                        'code': 400,
                        'msg': '经度值无效（需在 -180 到 180 之间）'
                    }, status=status.HTTP_400_BAD_REQUEST)
            except (ValueError, TypeError):
                return Response({
                    'code': 400,
                    'msg': '经度必须是有效数字（如 116.3974）'
                }, status=status.HTTP_400_BAD_REQUEST)

        # 3. 新增：处理签到时间段参数（可选字段）
        checkin_start_time = None
        checkin_end_time = None

        # 处理签到开始时间
        if data.get('checkin_start_time'):
            try:
                from datetime import datetime
                checkin_start_time = datetime.strptime(data['checkin_start_time'], '%H:%M').time()
            except ValueError:
                return Response({
                    'code': 400,
                    'msg': '签到开始时间格式错误，请使用 HH:MM 格式（如 08:00）'
                }, status=status.HTTP_400_BAD_REQUEST)

        # 处理签到结束时间
        if data.get('checkin_end_time'):
            try:
                from datetime import datetime
                checkin_end_time = datetime.strptime(data['checkin_end_time'], '%H:%M').time()
            except ValueError:
                return Response({
                    'code': 400,
                    'msg': '签到结束时间格式错误，请使用 HH:MM 格式（如 09:30）'
                }, status=status.HTTP_400_BAD_REQUEST)

        # 验证签到时间段的逻辑合理性
        if checkin_start_time and checkin_end_time:
            if checkin_start_time >= checkin_end_time:
                return Response({
                    'code': 400,
                    'msg': '签到开始时间不能晚于或等于签到结束时间'
                }, status=status.HTTP_400_BAD_REQUEST)

        # 3. 验证项目编号唯一性（原有逻辑不变）
        if Project.objects.filter(code=data['code']).exists():
            return Response({
                'code': 400,
                'msg': '项目编号已存在，请重新输入'
            }, status=status.HTTP_400_BAD_REQUEST)

        # 4. 验证分包商是否存在（原有逻辑不变）
        try:
            subcontractor = Company.objects.get(id=data['subcontractor'])
        except Company.DoesNotExist:
            return Response({
                'code': 400,
                'msg': '所选分包商不存在'
            }, status=status.HTTP_400_BAD_REQUEST)

        # 5. 验证分包商负责人（原有逻辑不变）
        subcontractor_leader = None
        if data.get('subcontractor_leader'):
            try:
                subcontractor_leader = User.objects.get(
                    id=data['subcontractor_leader'],
                    role=3,  # 确保是分包商负责人角色
                    company_id=subcontractor.id  # 负责人必须属于当前所选公司
                )
            except User.DoesNotExist:
                return Response({
                    'code': 400,
                    'msg': '所选分包商负责人不存在、角色不符或不属于当前公司'
                }, status=status.HTTP_400_BAD_REQUEST)

        # 6. 验证日期逻辑（原有逻辑不变）
        start_date = data.get('start_date')
        end_date = data.get('end_date')

        if end_date and end_date < start_date:
            return Response({
                'code': 400,
                'msg': '项目结束日期不能早于起始日期'
            }, status=status.HTTP_400_BAD_REQUEST)

        # 7. 创建项目实例（新增 lat、lng 和签到时间段字段的赋值）
        try:
            project = Project.objects.create(
                name=data['name'],
                code=data['code'],
                subcontractor=subcontractor,
                subcontractor_leader=subcontractor_leader,
                checkin_location=data.get('checkin_location'),
                start_date=start_date,
                end_date=end_date,
                status=0,  # 默认未启动状态
                creator=request.user,  # 当前登录用户（项目经理）
                create_time=timezone.now(),
                # ---------------------- 新增：经纬度字段赋值 ----------------------
                lat=project_lat,  # 传入校验后的纬度（None 则存为 NULL）
                lng=project_lng,  # 传入校验后的经度（None 则存为 NULL）
                # ---------------------- 新增：签到时间段字段赋值 ----------------------
                checkin_start_time=checkin_start_time,  # 签到开始时间（None 则存为 NULL）
                checkin_end_time=checkin_end_time  # 签到结束时间（None 则存为 NULL）
            )

            # 返回成功响应（可按需将 lat/lng 加入返回数据，方便前端展示）
            return Response({
                'code': 201,
                'msg': '项目创建成功',
                'data': {
                    'id': project.id,
                    'code': project.code,
                    'name': project.name,
                    'status': project.status,
                    'lat': project.lat,  # 可选：返回纬度
                    'lng': project.lng,  # 可选：返回经度
                    'create_time': project.create_time.strftime('%Y-%m-%d %H:%M:%S')
                }
            }, status=status.HTTP_201_CREATED)

        except Exception as e:
            # 记录错误日志
            logger = logging.getLogger(__name__)
            logger.error(f"创建项目失败: {str(e)}")

            return Response({
                'code': 500,
                'msg': '服务器内部错误，创建项目失败'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class ProjectView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, project_id=None):
        """获取项目列表或单个项目详情"""
        # 如果提供了project_id，则获取单个项目
        if project_id is not None:
            # 权限校验
            if request.user.role == 3:  # 普通用户（分包商负责人）
                try:
                    project = Project.objects.get(
                        id=project_id,
                        subcontractor_leader=request.user,
                        is_deleted=False
                    )
                except Project.DoesNotExist:
                    return Response({
                        'code': 404,
                        'msg': '项目不存在或您无权访问'
                    }, status=status.HTTP_404_NOT_FOUND)
            else:
                try:
                    project = Project.objects.get(id=project_id, is_deleted=False)
                except Project.DoesNotExist:
                    return Response({
                        'code': 404,
                        'msg': '项目不存在'
                    }, status=status.HTTP_404_NOT_FOUND)

            return Response({
                'code': 200,
                'msg': '获取项目详情成功',
                'data': self._serialize_project(project)
            })

        # 否则获取项目列表（您原有的代码）
        if request.user.role == 3:  # 普通用户（分包商负责人）
            queryset = Project.objects.filter(subcontractor_leader=request.user, is_deleted=False)
        else:  # 项目经理及以上角色可查看所有项目
            queryset = Project.objects.filter(is_deleted=False)

        # 处理批量获取指定ID的项目（用于深链接场景）
        project_ids = request.query_params.get('ids')
        if project_ids:
            try:
                id_list = [int(id) for id in project_ids.split(',')]
                queryset = queryset.filter(id__in=id_list)
            except ValueError:
                return Response({
                    'code': 400,
                    'msg': '项目ID格式错误'
                }, status=status.HTTP_400_BAD_REQUEST)

        project_list = [self._serialize_project(p) for p in queryset]

        return Response({
            'code': 200,
            'msg': '获取项目列表成功',
            'data': project_list
        })

    def put(self, request, project_id):
        """修改项目信息"""
        # 权限校验：仅允许项目经理或项目创建者修改
        project = get_object_or_404(Project, id=project_id)
        if request.user.role != 1 and request.user.id != project.creator_id:
            return Response({
                'code': 403,
                'msg': '无权修改该项目'
            }, status=status.HTTP_403_FORBIDDEN)

        data = request.data

        # 项目编号唯一性校验（如果修改了编号）
        if 'code' in data and data['code'] != project.code:
            if Project.objects.filter(code=data['code']).exists():
                return Response({
                    'code': 400,
                    'msg': '项目编号已存在'
                }, status=status.HTTP_400_BAD_REQUEST)

        # 验证分包商（如果修改了分包商）
        if 'subcontractor' in data:
            try:
                subcontractor = Company.objects.get(id=data['subcontractor'])
            except Company.DoesNotExist:
                return Response({
                    'code': 400,
                    'msg': '所选分包商不存在'
                }, status=status.HTTP_400_BAD_REQUEST)
            project.subcontractor = subcontractor

        # 验证分包商负责人（如果修改了负责人）
        if 'subcontractor_leader' in data:
            if not data['subcontractor_leader']:
                project.subcontractor_leader = None
            else:
                try:
                    subcontractor_leader = User.objects.get(
                        id=data['subcontractor_leader'],
                        role=3,
                        company_id=project.subcontractor.id
                    )
                    project.subcontractor_leader = subcontractor_leader
                except User.DoesNotExist:
                    return Response({
                        'code': 400,
                        'msg': '所选分包商负责人不存在或角色不符'
                    }, status=status.HTTP_400_BAD_REQUEST)

        # 更新其他字段
        if 'name' in data:
            project.name = data['name']
        if 'checkin_location' in data:
            project.checkin_location = data['checkin_location']
        if 'start_date' in data:
            project.start_date = data['start_date']
        if 'end_date' in data:
            # 验证日期逻辑
            if data['end_date'] and data['end_date'] < project.start_date:
                return Response({
                    'code': 400,
                    'msg': '项目结束日期不能早于起始日期'
                }, status=status.HTTP_400_BAD_REQUEST)
            project.end_date = data['end_date']
        if 'status' in data:
            # 状态变更逻辑校验
            if request.user.role != 1:
                return Response({
                    'code': 403,
                    'msg': '只有项目经理可以修改项目状态'
                }, status=status.HTTP_403_FORBIDDEN)
            project.status = data['status']

        project.save()

        return Response({
            'code': 200,
            'msg': '项目更新成功',
            'data': self._serialize_project(project)
        })

    def delete(self, request, project_id):
        """删除项目（逻辑删除）"""
        # 权限校验：仅允许项目经理删除项目
        if request.user.role != 1:
            return Response({
                'code': 403,
                'msg': '只有项目经理可以删除项目'
            }, status=status.HTTP_403_FORBIDDEN)

        project = get_object_or_404(Project, id=project_id)

        # 逻辑删除（标记为已删除）
        project.is_deleted = True
        project.deleted_time = timezone.now()
        project.save()

        return Response({
            'code': 200,
            'msg': '项目已成功删除'
        })

    def _serialize_project(self, project):
        """序列化项目对象（适配前端需求）"""
        status_map = {0: "not_started", 1: "doing", 2: "terminated", 3: "completed", 4: "pending"}
        return {
            'id': project.id,
            'name': project.name,
            'code': project.code,
            'subcontractor': {
                'id': project.subcontractor.id,
                'company_name': project.subcontractor.company_name  # 前端用subcontractorName，保持字段名一致
            } if project.subcontractor else None,
            'subcontractor_leader': {
                'id': project.subcontractor_leader.id,
                'username': project.subcontractor_leader.username,
                'phone': project.subcontractor_leader.phone  # 补充电话字段
            } if project.subcontractor_leader else None,
            'location': project.checkin_location,  # 重命名为location
            'start_date': project.start_date.strftime('%Y-%m-%d') if project.start_date else None,
            'end_date': project.end_date.strftime('%Y-%m-%d') if project.end_date else None,
            'status': status_map.get(project.status, "unknown"),  # 状态值映射为字符串
            'create_time': project.create_time.strftime('%Y-%m-%d'),  # 简化日期格式
            'progress': 0 if project.status == 0 else 100 if project.status in [2, 3] else 60  # 补充进度字段
        }


class BatchCreateUsersView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        """
        批量创建用户API - 修改版，自动添加到项目团队
        """
        print("收到批量创建用户请求")
        print("收到的请求头:", request.headers.get('Authorization'))
        print("Content-Type:", request.content_type)
        print(f"当前用户: {request.user.username}, 角色: {request.user.role}")

        # 权限校验：基于角色的权限检查
        user_role = request.user.role
        role_permissions = {
            1: [2, 3, 4],  # 项目经理可以创建EHS专员、分包商负责人、分包商员工
            2: [3, 4],  # EHS专员可以创建分包商负责人、分包商员工
            3: [4],  # 分包商负责人可以创建分包商员工
            4: []  # 分包商员工不能创建其他用户
        }

        allowed_roles = role_permissions.get(user_role, [])
        if not allowed_roles:
            logger.warning(f"用户 {request.user.username}(角色{user_role}) 尝试批量创建用户但没有权限")
            return Response({
                'code': 403,
                'msg': f'您的角色({user_role})没有批量创建用户的权限'
            }, status=status.HTTP_403_FORBIDDEN)

        # 实施速率限制
        cache_key = f'user_{request.user.id}_batch_import_cooldown'
        if cache.get(cache_key):
            return Response({
                'code': 429,
                'msg': '操作过于频繁，请稍后再试'
            }, status=status.HTTP_429_TOO_MANY_REQUESTS)

        cache.set(cache_key, True, 60)

        try:
            # 🆕 获取项目ID（必需参数）
            project_id = request.data.get('project_id')
            if not project_id:
                return Response({
                    'code': 400,
                    'msg': '缺少项目ID参数'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 🆕 验证项目是否存在
            try:
                target_project = Project.objects.get(id=project_id, is_deleted=False)
                print(f"目标项目: {target_project.name}")
            except Project.DoesNotExist:
                return Response({
                    'code': 400,
                    'msg': '指定的项目不存在'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 🆕 验证用户是否有权限向该项目添加成员
            if user_role in [1, 2]:  # 项目经理和EHS专员可以向任何项目添加
                pass
            elif user_role == 3:  # 分包商负责人只能向自己公司的项目添加
                if target_project.subcontractor_id != request.user.company_id:
                    return Response({
                        'code': 403,
                        'msg': '您只能向自己公司参与的项目添加成员'
                    }, status=status.HTTP_403_FORBIDDEN)
            else:
                return Response({
                    'code': 403,
                    'msg': '您没有权限向项目添加成员'
                }, status=status.HTTP_403_FORBIDDEN)

            # 获取公司ID
            company_id = request.data.get('company_id')
            if not company_id:
                company_id = request.user.company_id

            # 验证用户只能为自己的公司创建用户
            if str(request.user.company_id) != str(company_id):
                return Response({
                    'code': 403,
                    'msg': '您只能为自己的公司创建用户'
                }, status=status.HTTP_403_FORBIDDEN)

            # 验证公司是否存在
            try:
                company = Company.objects.get(id=company_id)
            except Company.DoesNotExist:
                return Response({
                    'code': 400,
                    'msg': '所选公司不存在'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 🆕 获取项目角色
            project_role = request.data.get('project_role', '员工')

            # 获取上传的文件
            excel_file = request.FILES.get('file')
            if not excel_file:
                return Response({
                    'code': 400,
                    'msg': '未提供文件'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 验证文件类型
            file_name = excel_file.name.lower()
            if not file_name.endswith(('.xlsx', '.xls')):
                return Response({
                    'code': 400,
                    'msg': '文件格式不支持，请上传.xlsx或.xls格式的Excel文件'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 验证文件大小（限制为2MB）
            if excel_file.size > 2 * 1024 * 1024:
                return Response({
                    'code': 400,
                    'msg': '文件大小超过限制(2MB)'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 读取Excel数据
            try:
                df = pd.read_excel(excel_file)
            except Exception as e:
                logger.error(f"解析Excel文件失败: {str(e)}", exc_info=True)
                return Response({
                    'code': 400,
                    'msg': f'解析Excel文件失败: {str(e)}'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 验证数据行数
            if len(df) == 0:
                return Response({
                    'code': 400,
                    'msg': 'Excel文件中没有数据'
                }, status=status.HTTP_400_BAD_REQUEST)

            if len(df) > 500:
                return Response({
                    'code': 400,
                    'msg': f'一次最多导入500条记录，当前文件包含{len(df)}条记录'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 验证必要的列是否存在
            required_columns = ['username', 'password', 'phone', 'role']
            missing_columns = [col for col in required_columns if col not in df.columns]
            if missing_columns:
                return Response({
                    'code': 400,
                    'msg': f'Excel文件缺少必要的列: {", ".join(missing_columns)}'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 记录操作日志
            logger.info(
                f"用户 {request.user.username}(角色{user_role}) 开始批量导入用户到项目{target_project.name}，共{len(df)}条记录")

            # 数据验证和清洗
            valid_records = []
            invalid_records = []

            for index, row in df.iterrows():
                errors = {}

                # 验证用户名
                username = str(row.get('username', '')).strip()
                if not username:
                    errors['username'] = '用户名不能为空'
                elif User.objects.filter(username=username).exists():
                    errors['username'] = '用户名已存在'

                # 验证密码
                password = str(row.get('password', ''))
                if not password or len(password) < 6:
                    errors['password'] = '密码长度不能少于6位'

                # 验证手机号
                phone = str(row.get('phone', '')).strip()
                if not phone:
                    errors['phone'] = '手机号不能为空'
                elif not phone.isdigit() or len(phone) != 11:
                    errors['phone'] = '请输入有效的11位手机号'
                elif User.objects.filter(phone=phone).exists():
                    errors['phone'] = '该手机号已注册'

                # 验证角色 - 添加权限检查
                try:
                    role_value = int(row.get('role'))
                    if role_value not in dict(User.ROLE_CHOICES).keys():
                        errors['role'] = '请选择有效的角色类型'
                    elif role_value not in allowed_roles:
                        errors['role'] = f'您没有权限创建角色为{role_value}的用户，允许创建的角色: {allowed_roles}'
                except (ValueError, TypeError):
                    errors['role'] = '角色类型格式错误'

                # 验证邮箱（可选）
                email = str(row.get('email', '')).strip()
                if email and '@' not in email:
                    errors['email'] = '邮箱格式不正确'

                # 🆕 获取Excel中的项目角色（如果有）
                excel_project_role = str(row.get('project_role', '')).strip()

                # 如果有错误，记录到无效记录中
                if errors:
                    invalid_records.append({
                        'row': index + 2,
                        'data': {
                            'username': username,
                            'phone': phone,
                            'role': str(row.get('role', '')),
                            'email': email,
                            'project_role': excel_project_role
                        },
                        'errors': errors
                    })
                else:
                    # 记录有效数据
                    valid_records.append({
                        'username': username,
                        'password': password,
                        'phone': phone,
                        'role': role_value,
                        'email': email,
                        'company_id': company_id,
                        'project_role': excel_project_role or project_role  # 🆕 项目角色
                    })

            # 如果没有有效记录，直接返回错误
            if not valid_records:
                return Response({
                    'code': 400,
                    'msg': '没有有效的用户记录可以导入',
                    'invalid_records': invalid_records
                }, status=status.HTTP_400_BAD_REQUEST)

            # 🆕 使用事务创建用户并添加到项目团队
            success_count = 0
            fail_count = 0
            failed_records = []
            created_users = []
            added_to_project_count = 0

            try:
                with transaction.atomic():
                    for record in valid_records:
                        try:
                            # 🔄 1. 创建用户
                            user = User.objects.create_user(
                                username=record['username'],
                                password=record['password'],
                                phone=record['phone'],
                                role=record['role'],
                                email=record['email'],
                                company_id=record['company_id']
                            )
                            success_count += 1
                            created_users.append({
                                'id': user.id,
                                'username': user.username,
                                'phone': user.phone,
                                'role': user.role,
                                'email': user.email,
                                'project_role': record['project_role']
                            })
                            logger.info(f"成功创建用户: {user.username}")

                            # 🆕 2. 自动添加到项目团队
                            try:
                                # 检查用户是否已经在项目团队中
                                existing_member = ProjectTeamMember.objects.filter(
                                    project=target_project,
                                    user=user
                                ).first()

                                if not existing_member:
                                    # 创建项目团队成员关系
                                    ProjectTeamMember.objects.create(
                                        project=target_project,
                                        user=user,
                                        project_role=record['project_role'],
                                        created_by=request.user,
                                        remarks=f'批量导入时自动添加 - 由{request.user.username}操作于{timezone.now().strftime("%Y-%m-%d %H:%M")}'
                                    )
                                    added_to_project_count += 1
                                    logger.info(f"成功将用户 {user.username} 添加到项目 {target_project.name}")
                                elif existing_member.status != 'active':
                                    # 如果用户之前在项目中但已离职，重新激活
                                    existing_member.reactivate(operator=request.user)
                                    added_to_project_count += 1
                                    logger.info(
                                        f"重新激活用户 {user.username} 在项目 {target_project.name} 中的成员身份")
                                else:
                                    logger.info(f"用户 {user.username} 已经是项目 {target_project.name} 的活跃成员")

                            except Exception as e:
                                # 🚨 重要：如果添加到项目失败，回滚用户创建
                                logger.error(f"添加用户 {user.username} 到项目失败: {str(e)}")
                                raise e  # 抛出异常，触发事务回滚

                        except Exception as e:
                            fail_count += 1
                            failed_records.append({
                                'data': {
                                    'username': record['username'],
                                    'phone': record['phone'],
                                    'role': record['role'],
                                    'email': record['email']
                                },
                                'error': str(e)
                            })
                            logger.error(f"创建用户或添加到项目失败: {str(e)}", exc_info=True)

            except Exception as e:
                logger.error(f"批量创建用户事务失败: {str(e)}", exc_info=True)
                return Response({
                    'code': 500,
                    'msg': f'批量创建失败: {str(e)}',
                    'invalid_records': invalid_records,
                    'failed_records': failed_records
                }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

            # 记录成功日志
            logger.info(
                f"用户 {request.user.username} 批量导入用户完成，成功: {success_count}，失败: {len(invalid_records) + fail_count}，添加到项目: {added_to_project_count}")

            # 🆕 构建返回结果
            response_data = {
                'code': 200,
                'msg': '批量导入完成',
                'success_count': success_count,
                'fail_count': len(invalid_records) + fail_count,
                'total_count': len(df),
                'invalid_records': invalid_records[:50] if invalid_records else [],
                'failed_records': failed_records[:50] if failed_records else [],
                'created_users': created_users[:10] if created_users else [],
                'user_info': {
                    'username': request.user.username,
                    'role': request.user.role,
                    'allowed_create_roles': allowed_roles,
                    'company_id': request.user.company_id
                },
                'project_info': {
                    'project_id': target_project.id,
                    'project_name': target_project.name,
                    'project_code': target_project.code,
                    'added_to_project_count': added_to_project_count,
                    'members_already_existed': success_count - added_to_project_count
                }
            }

            return Response(response_data, status=status.HTTP_200_OK)

        except Exception as e:
            logger.error(f"批量创建用户意外错误: {str(e)}", exc_info=True)
            return Response({
                'code': 500,
                'msg': f'服务器错误: {str(e)}'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    def _get_default_project_role(self, user_role):
        """根据用户系统角色确定默认的项目角色"""
        role_mapping = {
            1: '项目经理',
            2: 'EHS专员',
            3: '分包商负责人',
            4: '分包商员工'
        }
        return role_mapping.get(user_role, '团队成员')


class ProjectTeamView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, project_id):
        """
        获取项目团队成员列表 - 基于 ProjectTeamMember 关联表
        """
        print(f"收到获取项目团队请求 - 项目ID: {project_id}")
        print(f"当前用户: {request.user.username}, 角色: {request.user.role}")

        try:
            # 验证项目是否存在
            project = get_object_or_404(Project, id=project_id, is_deleted=False)

            # 权限检查
            user_role = request.user.role
            user_company = request.user.company_id

            # 分包商用户只能查看自己公司参与的项目团队
            if user_role in [3, 4]:  # 分包商负责人和员工
                if project.subcontractor_id != user_company:
                    return Response({
                        'code': 403,
                        'msg': '您没有权限查看该项目的团队信息'
                    }, status=status.HTTP_403_FORBIDDEN)

            # 🔄 主要修改：通过 ProjectTeamMember 关联表获取团队成员
            team_members = ProjectTeamMember.objects.filter(
                project_id=project_id,
                status='active'  # 只获取在职成员
            ).select_related('user', 'user__company').order_by('join_date', 'user__role')

            print(f"找到 {team_members.count()} 个活跃团队成员")

            # 获取公司名称的辅助函数
            def get_company_name(company):
                if not company:
                    return ''
                return company.company_name

            # 获取用户角色显示名称
            def get_role_display(user):
                return user.get_role_display()

            # 🆕 构建团队数据 - 基于关联表
            team_data = []
            for member in team_members:
                user = member.user

                # 🆕 计算在项目中的天数
                days_in_project = (timezone.now().date() - member.join_date).days

                team_data.append({
                    'id': user.id,
                    'membership_id': member.id,  # 🆕 关联表ID，用于后续操作
                    'name': user.username,
                    'phone': user.phone or '',
                    'email': user.email or '',
                    'role': user.role,
                    'role_name': get_role_display(user),
                    'project_role': member.project_role or get_role_display(user),  # 🆕 项目中的具体角色
                    'company': get_company_name(user.company),
                    'idCard': '',  # 如果您的User模型有身份证字段，可以添加
                    'status': member.status,  # 🆕 使用关联表中的状态
                    'expiryDate': member.leave_date.strftime('%Y-%m-%d') if member.leave_date else '',
                    'joinDate': member.join_date.strftime('%Y-%m-%d'),
                    'can_checkin': member.can_checkin,  # 🆕 签到权限
                    'can_view_reports': member.can_view_reports,  # 🆕 查看报告权限
                    'days_in_project': days_in_project,  # 🆕 在项目中的天数
                    'remarks': member.remarks or '',  # 🆕 备注信息
                    'created_by': member.created_by.username if member.created_by else '',  # 🆕 添加人
                })

            print(f"构建团队数据完成，共 {len(team_data)} 人")

            # 🆕 统计信息 - 基于实际的项目团队成员
            total_count = len(team_data)

            # 按系统角色统计
            manager_count = len([m for m in team_data if m['role'] in [1, 2]])  # 项目经理、EHS专员
            worker_count = len([m for m in team_data if m['role'] in [3, 4]])  # 分包商负责人、员工
            visitor_count = len([m for m in team_data if m['role'] == 5])  # 访问者（如果有）

            # 🆕 按项目角色统计
            project_role_stats = {}
            for member in team_data:
                role = member['project_role']
                project_role_stats[role] = project_role_stats.get(role, 0) + 1

            # 🆕 按公司统计
            company_stats = {}
            for member in team_data:
                company = member['company']
                if company:
                    company_stats[company] = company_stats.get(company, 0) + 1

            # 🆕 最近加入的成员（最近7天）
            recent_members = [
                m for m in team_data
                if m['days_in_project'] <= 7
            ]

            print(
                f"团队统计 - 总计: {total_count}, 管理人员: {manager_count}, 现场人员: {worker_count}, 访问者: {visitor_count}")
            print(f"项目角色分布: {project_role_stats}")
            print(f"公司分布: {company_stats}")

            logger.info(f"成功获取项目{project_id}团队信息，共{total_count}人")

            return Response({
                'code': 200,
                'msg': '获取团队信息成功',
                'data': team_data,
                'statistics': {
                    'total_count': total_count,
                    'manager_count': manager_count,
                    'worker_count': worker_count,
                    'visitor_count': visitor_count,
                    'recent_members_count': len(recent_members),  # 🆕 最近加入成员数
                    'project_role_distribution': project_role_stats,  # 🆕 项目角色分布
                    'company_distribution': company_stats,  # 🆕 公司分布
                    'project_info': {
                        'id': project.id,
                        'name': project.name,
                        'code': project.code,
                        'status': project.status,
                        'status_display': project.get_status_display(),
                        'subcontractor': get_company_name(project.subcontractor),
                        'start_date': project.start_date.strftime('%Y-%m-%d'),
                        'end_date': project.end_date.strftime('%Y-%m-%d') if project.end_date else '',
                        'creator': project.creator.username if project.creator else ''
                    }
                }
            }, status=status.HTTP_200_OK)

        except Project.DoesNotExist:
            return Response({
                'code': 404,
                'msg': '项目不存在或已删除'
            }, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            logger.error(f"获取项目团队失败: {str(e)}", exc_info=True)
            return Response({
                'code': 500,
                'msg': f'服务器错误: {str(e)}'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class ProjectTeamMemberManageView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, project_id):
        """添加团队成员到项目"""
        try:
            project = get_object_or_404(Project, id=project_id, is_deleted=False)

            # 权限检查：只有项目经理和EHS专员可以添加成员
            if request.user.role not in [1, 2]:
                return Response({
                    'code': 403,
                    'msg': '只有项目经理和EHS专员可以添加团队成员'
                }, status=status.HTTP_403_FORBIDDEN)

            user_ids = request.data.get('user_ids', [])
            project_role = request.data.get('project_role', '员工')

            if not user_ids:
                return Response({
                    'code': 400,
                    'msg': '请选择要添加的用户'
                }, status=status.HTTP_400_BAD_REQUEST)

            added_count = 0
            errors = []

            with transaction.atomic():
                for user_id in user_ids:
                    try:
                        user = User.objects.get(id=user_id, is_active=True)

                        # 检查是否已经是团队成员
                        existing_member = ProjectTeamMember.objects.filter(
                            project=project,
                            user=user
                        ).first()

                        if existing_member:
                            if existing_member.status == 'active':
                                errors.append(f'{user.username} 已经是团队成员')
                                continue
                            else:
                                # 重新激活已离职的成员
                                existing_member.reactivate(operator=request.user)
                                added_count += 1
                                continue

                        # 创建新的团队成员关系
                        ProjectTeamMember.objects.create(
                            project=project,
                            user=user,
                            project_role=project_role,
                            created_by=request.user,
                            remarks=f'由{request.user.username}手动添加'
                        )
                        added_count += 1

                    except User.DoesNotExist:
                        errors.append(f'用户ID {user_id} 不存在')
                    except ValidationError as e:
                        errors.append(f'{user.username}: {str(e)}')

            return Response({
                'code': 200,
                'msg': f'成功添加{added_count}名团队成员',
                'added_count': added_count,
                'errors': errors
            }, status=status.HTTP_200_OK)

        except Exception as e:
            logger.error(f"添加团队成员失败: {str(e)}", exc_info=True)
            return Response({
                'code': 500,
                'msg': f'服务器错误: {str(e)}'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    def delete(self, request, project_id, member_id):
        """移除团队成员"""
        try:
            member = get_object_or_404(
                ProjectTeamMember,
                id=member_id,
                project_id=project_id
            )

            # 权限检查
            if request.user.role not in [1, 2]:
                return Response({
                    'code': 403,
                    'msg': '只有项目经理和EHS专员可以移除团队成员'
                }, status=status.HTTP_403_FORBIDDEN)

            # 不能移除项目创建者
            if member.user == member.project.creator:
                return Response({
                    'code': 400,
                    'msg': '不能移除项目创建者'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 软删除：设置为离职状态
            member.deactivate(operator=request.user)

            return Response({
                'code': 200,
                'msg': '成功移除团队成员'
            }, status=status.HTTP_200_OK)

        except Exception as e:
            logger.error(f"移除团队成员失败: {str(e)}", exc_info=True)
            return Response({
                'code': 500,
                'msg': f'服务器错误: {str(e)}'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
@permission_classes([IsAuthenticated])  # 验证用户已登录（根据需求调整）
def map_api(request):
    """
    地图公共接口：支持多种地图操作
    请求参数：
    - action: 操作类型（如 "distance" 计算距离, "reverse_geocoder" 逆地址解析）
    - params: 对应操作的参数（字典）
    """
    # 1. 获取请求参数
    action = request.data.get("action")
    params = request.data.get("params", {})

    if not action:
        return Response({"code": 400, "msg": "缺少action参数"}, status=400)

    # 2. 初始化地图服务
    try:
        map_service = TencentMapService()
    except Exception as e:
        return Response({"code": 500, "msg": str(e)}, status=500)

    # 3. 根据action调用对应方法
    result = None
    if action == "distance":
        # 计算距离：需要起点和终点经纬度
        required_params = ["from_lng", "from_lat", "to_lng", "to_lat"]
        if not all(p in params for p in required_params):
            return Response({"code": 400, "msg": "distance操作缺少参数"}, status=400)
        result = map_service.calculate_distance(
            params["from_lng"], params["from_lat"],
            params["to_lng"], params["to_lat"]
        )
        result = {"distance": result} if result is not None else None

    elif action == "reverse_geocoder":
        # 逆地址解析：需要经纬度
        if not all(p in params for p in ["lng", "lat"]):
            return Response({"code": 400, "msg": "reverse_geocoder操作缺少参数"}, status=400)
        result = map_service.reverse_geocoder(params["lng"], params["lat"])

    else:
        return Response({"code": 400, "msg": f"不支持的action：{action}"}, status=400)

    # 4. 返回结果
    if result is not None:
        return Response({"code": 200, "data": result})
    else:
        return Response({"code": 500, "msg": f"{action}操作失败"}, status=500)


# app01/views.py

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_map_key(request):
    """提供地图API Key给前端"""
    if hasattr(settings, 'TENCENT_MAP_KEY'):
        return Response({
            "code": 200,
            "data": {
                "key": settings.TENCENT_MAP_KEY
            }
        })
    return Response({
        "code": 500,
        "msg": "地图API Key未配置"
    }, status=500)


class CheckinView(APIView):
    """
    签到功能整合视图类：
    - GET: 查询今日签到状态
    - POST: 执行签到操作
    """
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]  # 仅登录用户可访问

    def dispatch(self, request, *args, **kwargs):
        try:
            print("\n===== 进入dispatch方法 =====")
            print("请求方法：", request.method)
            print("请求头：", request.headers.get('Authorization'))

            # 只保留DRF的处理流程，不主动访问request.data
            response = super().dispatch(request, *args, **kwargs)
            return response  # 直接返回处理结果

        except Exception as e:
            print("\n===== dispatch阶段错误 =====")
            print(traceback.format_exc())
            print("=========================================\n")

            from rest_framework.renderers import JSONRenderer
            response = Response(
                {"code": 500, "msg": f"请求处理失败：{str(e)}"},
                status=500
            )
            response.accepted_renderer = JSONRenderer()
            response.accepted_media_type = "application/json"
            response.renderer_context = self.get_renderer_context()
            return response

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # 初始化公共属性（共享变量）
        self.current_user = None  # 当前用户
        self.today = None  # 今日日期
        self.map_service = TencentMapService()  # 地图工具实例（共享）
        self.CHECKIN_RANGE = 500  # 签到有效范围（500米，可改为配置项）

    def _init_common_data(self, request):
        """初始化公共数据（在GET/POST中复用）"""
        self.current_user = request.user
        self.today = timezone.now().date()

    # ---------------------- GET：查询今日签到状态 ----------------------
    def get(self, request):
        """查询当前用户今日的签到状态"""
        self._init_common_data(request)  # 初始化公共数据

        # 查找今日最新签到记录
        today_checkin = CheckinRecord.objects.filter(
            user=self.current_user,
            checkin_date=self.today
        ).select_related('project').order_by('-checkin_time').first()

        # 构造返回数据
        if today_checkin:
            return Response({
                "code": 200,
                "msg": "今日已签到",
                "data": {
                    "checkin_record": self._format_checkin_record(today_checkin)
                }
            })
        else:
            return Response({
                "code": 200,
                "msg": "今日未签到",
                "data": {"checkin_record": None}
            })

    # ---------------------- POST：执行签到操作 ----------------------
    def post(self, request):
        """执行签到核心逻辑"""
        try:
            self._init_common_data(request)  # 初始化公共数据

            # 1. 获取并校验参数
            project_id = request.data.get("project_id")
            user_lat = request.data.get("user_lat")
            user_lng = request.data.get("user_lng")
            address = request.data.get("address", "")

            if not all([project_id, user_lat, user_lng]):
                return Response(
                    {"code": 400, "msg": "缺少必填参数：项目ID、纬度、经度"},
                    status=400
                )

            # 2. 校验项目和成员权限（提取为独立方法，减少冗余）
            target_project = self._validate_project_and_permission(project_id)
            if isinstance(target_project, Response):  # 权限校验失败
                return target_project

            # 3. 校验重复签到
            if CheckinRecord.objects.filter(
                    user=self.current_user,
                    project=target_project,
                    checkin_date=self.today
            ).exists():
                return Response(
                    {"code": 400, "msg": f"今日已签到「{target_project.name}」"},
                    status=400
                )

            # 4. 签到时间验证（新增）
            time_valid, time_message = self._validate_checkin_time(target_project)
            if not time_valid:
                return Response(
                    {"code": 400, "msg": time_message},
                    status=400
                )

            # 5. 位置范围验证（提取为独立方法）
            distance_result = self._validate_location(
                target_project, float(user_lng), float(user_lat)
            )
            if isinstance(distance_result, Response):  # 位置验证失败
                return distance_result
            distance, is_valid = distance_result

            # 6. 判断迟到状态（提取为独立方法，传入project参数）
            is_late, late_minutes = self._check_late_status(target_project)

            # 7. 创建签到记录并返回结果
            return self._create_checkin_record(
                target_project, float(user_lat), float(user_lng),
                address, distance, is_valid, is_late, late_minutes
            )
        except Exception as e:
            # 强制打印完整错误堆栈
            print("\n===== 签到操作错误详情 =====")
            print(traceback.format_exc())  # 这行一定会输出错误堆栈
            print("===========================\n")
            # 返回错误响应
            return Response(
                {"code": 500, "msg": f"服务器错误：{str(e)}"},
                status=500
            )

    # ---------------------- 以下为共享方法（减少冗余） ----------------------
    def _format_checkin_record(self, record):
        """格式化签到记录（GET和POST返回时复用）"""
        return {
            "id": record.id,
            "checkin_time": record.checkin_time.strftime("%Y-%m-%d %H:%M:%S"),
            "checkin_status": record.checkin_status,
            "late_minutes": record.lateMinutes if hasattr(record, 'lateMinutes') else 0,
            "address": record.address,
            "distance": record.distance,
            "project": {
                "id": record.project.id,
                "name": record.project.name
            }
        }

    def _validate_project_and_permission(self, project_id):
        """校验项目存在性和用户权限：
        - 允许：项目负责人（subcontractor_lead_id匹配） 或 活跃团队成员（原逻辑）
        - 拒绝：非负责人且非团队成员
        """
        try:
            # 1. 校验项目是否存在且未删除
            project = Project.objects.get(id=project_id, is_deleted=False)

            # 2. 获取当前用户ID（用于与subcontractor_lead_id比较）
            current_user_id = self.current_user.id

            # 3. 条件1：是否是项目负责人（subcontractor_lead_id匹配当前用户ID）
            is_leader = (project.subcontractor_leader_id == current_user_id)

            # 4. 条件2：是否是活跃团队成员（原逻辑）
            is_active_member = ProjectTeamMember.objects.filter(
                user=self.current_user,
                project=project,
                status="active",
                can_checkin=True
            ).exists()

            # 5. 任一条件满足即有权限
            if is_leader or is_active_member:
                return project  # 有权限，返回项目对象
            else:
                return Response(
                    {
                        "code": 403,
                        "msg": "无权限签到该项目（非负责人且非活跃团队成员）"
                    },
                    status=403
                )

        except Project.DoesNotExist:
            return Response(
                {"code": 404, "msg": "项目不存在或已删除"},
                status=404
            )

    def _validate_location(self, project, user_lng, user_lat):
        """验证用户位置是否在有效范围（POST中复用）"""
        try:
            print(f"开始位置验证 - 用户位置: ({user_lat}, {user_lng})")
            
            project_lat = project.lat
            project_lng = project.lng
            if not (project_lat and project_lng):
                print("项目未配置签到位置")
                return Response(
                    {"code": 500, "msg": "项目未配置签到位置"},
                    status=500
                )
            
            print(f"项目位置: ({project_lat}, {project_lng})")
            print(f"项目纬度：{project_lat} {type(project_lat)}")
            print(f"项目经度：{project_lng} {type(project_lng)}")
            
            # 添加详细的参数检查
            print(f"调用calculate_distance参数:")
            print(f"  from_lng: {user_lng} (type: {type(user_lng)})")
            print(f"  from_lat: {user_lat} (type: {type(user_lat)})")
            print(f"  to_lng: {project_lng} (type: {type(project_lng)})")
            print(f"  to_lat: {project_lat} (type: {type(project_lat)})")

            distance = self.map_service.calculate_distance(
                from_lng=user_lng,
                from_lat=user_lat,
                to_lng=project_lng,
                to_lat=project_lat
            )
            
            print(f"计算的距离：{distance} (type: {type(distance)})")
            
            if distance is None:
                print("距离计算返回None")
                return Response(
                    {"code": 500, "msg": "位置验证失败"},
                    status=500
                )
            
            print(f"距离验证结果: {distance}米，有效范围: {self.CHECKIN_RANGE}米")
            return (distance, distance <= self.CHECKIN_RANGE)
            
        except Exception as e:
            print(f"位置验证异常: {str(e)}")
            print(traceback.format_exc())
            return Response(
                {"code": 500, "msg": f"位置验证异常：{str(e)}"},
                status=500
            )

    def _check_late_status(self, project):
        """判断是否迟到（POST中复用）
        规则：
        1. 在签到时间段内：不算迟到
        2. 超过签到结束时间15分钟内：不算迟到（宽限时间）
        3. 超过签到结束时间15-30分钟内：算迟到
        """
        now = timezone.now()
        current_time = now.time()
        
        # 如果项目没有设置签到时间段，使用默认的9:00作为迟到判断基准
        if not project.checkin_start_time and not project.checkin_end_time:
            # 使用默认的9:00作为迟到判断
            checkin_hour = now.hour
            checkin_minute = now.minute
            is_late = checkin_hour > 9 or (checkin_hour == 9 and checkin_minute > 0)
            late_minutes = (checkin_hour - 9) * 60 + checkin_minute if is_late else 0
            return (is_late, late_minutes)
        
        # 如果只设置了开始时间，没有结束时间
        if project.checkin_start_time and not project.checkin_end_time:
            if current_time >= project.checkin_start_time:
                return (False, 0)  # 在开始时间之后，不算迟到
            else:
                return (False, 0)  # 早于开始时间，不算迟到（但通常不允许签到）
        
        # 如果只设置了结束时间，没有开始时间
        if project.checkin_end_time and not project.checkin_start_time:
            from datetime import datetime
            end_datetime = datetime.combine(now.date(), project.checkin_end_time)
            current_datetime = datetime.combine(now.date(), current_time)
            diff_minutes = int((current_datetime - end_datetime).total_seconds() / 60)
            
            if diff_minutes <= 15:
                return (False, 0)  # 15分钟内不算迟到
            elif diff_minutes <= 30:
                return (True, diff_minutes)  # 15-30分钟内算迟到
            else:
                return (True, diff_minutes)  # 超过30分钟也算迟到（但签到会失败）
        
        # 如果同时设置了开始和结束时间
        if project.checkin_start_time and project.checkin_end_time:
            from datetime import datetime
            
            start_datetime = datetime.combine(now.date(), project.checkin_start_time)
            end_datetime = datetime.combine(now.date(), project.checkin_end_time)
            current_datetime = datetime.combine(now.date(), current_time)
            
            # 计算当前时间与结束时间的差值（分钟）
            diff_minutes = int((current_datetime - end_datetime).total_seconds() / 60)
            
            if project.checkin_start_time <= current_time <= project.checkin_end_time:
                # 在正常签到时间段内，不算迟到
                return (False, 0)
            elif current_time < project.checkin_start_time:
                # 早于开始时间，不算迟到（但通常不允许签到）
                return (False, 0)
            elif diff_minutes <= 15:
                # 超过结束时间15分钟内，不算迟到（宽限时间）
                return (False, 0)
            elif diff_minutes <= 30:
                # 超过结束时间15-30分钟内，算迟到
                return (True, diff_minutes)
            else:
                # 超过结束时间30分钟后，算迟到（但签到会失败）
                return (True, diff_minutes)
        
        return (False, 0)

    def _validate_checkin_time(self, project):
        """验证签到时间是否在允许的范围内
        规则：
        1. 在签到时间段内：正常签到
        2. 超过签到结束时间15分钟内：允许签到（但记为迟到）
        3. 超过签到结束时间30分钟后：签到失败
        """
        now = timezone.now()
        current_time = now.time()
        
        # 如果项目没有设置签到时间段，允许任何时间签到
        if not project.checkin_start_time and not project.checkin_end_time:
            return True, "无时间限制"
        
        # 如果只设置了开始时间
        if project.checkin_start_time and not project.checkin_end_time:
            if current_time >= project.checkin_start_time:
                return True, f"签到时间正常（开始时间：{project.checkin_start_time.strftime('%H:%M')}）"
            else:
                return False, f"签到时间过早，请在 {project.checkin_start_time.strftime('%H:%M')} 之后签到"
        
        # 如果只设置了结束时间
        if project.checkin_end_time and not project.checkin_start_time:
            # 计算当前时间与结束时间的差值（分钟）
            from datetime import datetime, timedelta
            end_datetime = datetime.combine(now.date(), project.checkin_end_time)
            current_datetime = datetime.combine(now.date(), current_time)
            diff_minutes = int((current_datetime - end_datetime).total_seconds() / 60)
            
            if diff_minutes <= 15:  # 15分钟内允许签到
                return True, f"签到时间正常（结束时间：{project.checkin_end_time.strftime('%H:%M')}）"
            elif diff_minutes <= 30:  # 15-30分钟内允许签到但记为迟到
                return True, f"签到时间正常（结束时间：{project.checkin_end_time.strftime('%H:%M')}）"
            else:  # 超过30分钟签到失败
                return False, f"签到时间过晚，超过结束时间30分钟，无法签到"
        
        # 如果同时设置了开始和结束时间
        if project.checkin_start_time and project.checkin_end_time:
            from datetime import datetime, timedelta
            
            start_datetime = datetime.combine(now.date(), project.checkin_start_time)
            end_datetime = datetime.combine(now.date(), project.checkin_end_time)
            current_datetime = datetime.combine(now.date(), current_time)
            
            # 计算当前时间与结束时间的差值（分钟）
            diff_minutes = int((current_datetime - end_datetime).total_seconds() / 60)
            
            if project.checkin_start_time <= current_time <= project.checkin_end_time:
                # 在正常签到时间段内
                return True, f"签到时间正常（{project.checkin_start_time.strftime('%H:%M')} - {project.checkin_end_time.strftime('%H:%M')}）"
            elif current_time < project.checkin_start_time:
                # 早于开始时间
                return False, f"签到时间过早，请在 {project.checkin_start_time.strftime('%H:%M')} - {project.checkin_end_time.strftime('%H:%M')} 之间签到"
            elif diff_minutes <= 15:
                # 超过结束时间15分钟内，允许签到
                return True, f"签到时间正常（{project.checkin_start_time.strftime('%H:%M')} - {project.checkin_end_time.strftime('%H:%M')}）"
            elif diff_minutes <= 30:
                # 超过结束时间15-30分钟内，允许签到但记为迟到
                return True, f"签到时间正常（{project.checkin_start_time.strftime('%H:%M')} - {project.checkin_end_time.strftime('%H:%M')}）"
            else:
                # 超过结束时间30分钟后，签到失败
                return False, f"签到时间过晚，超过结束时间30分钟，无法签到"
        
        return True, "签到时间验证通过"

    def _create_checkin_record(self, project, user_lat, user_lng, address,
                             distance, is_valid, is_late, late_minutes):
        """创建签到记录（POST中复用）"""
        try:
            # 确定签到状态和备注
            if is_valid:
                status = "late" if is_late else "normal"
                remarks = f"{'迟到' if is_late else '正常'}签到，距离项目{distance}米"
            else:
                status = "invalid"
                remarks = f"超出范围{distance - self.CHECKIN_RANGE}米（允许{self.CHECKIN_RANGE}米内）"

            # 创建记录
            new_checkin = CheckinRecord.objects.create(
                user=self.current_user,
                project=project,
                checkin_time=timezone.now(),
                checkin_date=self.today,
                checkin_status=status,
                latitude=user_lat,
                longitude=user_lng,
                address=address,
                distance=distance,
                remarks=remarks,
                project_checkin_lat=project.lat,
                project_checkin_lng=project.lng
            )

            return Response({
                "code": 200,
                "msg": "签到成功" if is_valid else "签到无效（超出范围）",
                "data": {"checkin_record": self._format_checkin_record(new_checkin)}
            })
        except Exception as e:
            return Response(
                {"code": 500, "msg": f"创建签到记录失败：{str(e)}"},
                status=500
            )


'安全须知增删改'

class SafetyClauseSerializer(serializers.ModelSerializer):
    class Meta:
        model = SafetyClause
        fields = ['id', 'clause_no', 'content', 'is_required', 'create_time', 'guideline']
        read_only_fields = ['id', 'create_time']


class SafetyAttachmentSerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = SafetyAttachment
        fields = ['id', 'file_name', 'file_type', 'file_size', 'download_count', 'file_url', 'upload_time']
        read_only_fields = ['id', 'download_count', 'file_url', 'upload_time']

    def get_file_url(self, obj):
        if obj.file_path and hasattr(self, 'context') and 'request' in self.context:
            request = self.context['request']
            return request.build_absolute_uri(os.path.join(settings.MEDIA_URL, obj.file_path))
        return None


class SafetyGuidelineSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source='project.name', read_only=True)
    creator_name = serializers.CharField(source='creator.username', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = SafetyGuideline
        fields = [
            'id', 'title', 'project', 'project_name', 'type', 'version',
            'status', 'status_display', 'creator', 'creator_name',
            'read_count', 'confirm_count', 'create_time',
        ]
        read_only_fields = ['read_count', 'confirm_count', 'create_time']


class SafetyGuidelineDetailSerializer(SafetyGuidelineSerializer):
    clauses = SafetyClauseSerializer(many=True, read_only=True)
    attachments = SafetyAttachmentSerializer(many=True, read_only=True)

    class Meta(SafetyGuidelineSerializer.Meta):
        fields = SafetyGuidelineSerializer.Meta.fields + ['clauses', 'attachments', 'update_time']



class UserGuidelineRelationSerializer(serializers.ModelSerializer):
    """用于返回用户专属安全须知（含阅读状态）"""
    # 嵌套安全须知详情（复用已有序列化器，避免重复代码）
    guideline = SafetyGuidelineDetailSerializer(read_only=True)
    # 阅读状态中文显示
    read_status_display = serializers.CharField(source='get_read_status_display', read_only=True)
    # 有效期格式化显示（处理永久有效场景）
    valid_until_display = serializers.SerializerMethodField(read_only=True)
    confirm_scene_display = serializers.CharField(source='get_confirm_scene_display', read_only=True)

    class Meta:
        model = UserGuidelineRelation
        fields = [
            'id', 'guideline', 'read_status', 'read_status_display',
            'read_time', 'valid_hours', 'valid_until', 'valid_until_display',
            'confirm_sequence', 'confirm_scene_display'
        ]
        read_only_fields = fields  # 所有字段均为只读

    def get_valid_until_display(self, obj):
        """处理有效期显示：永久有效或格式化时间"""
        if not obj.valid_until:
            return "永久有效"
        return obj.valid_until.strftime("%Y-%m-%d %H:%M:%S")


# 新增：标记已读响应序列化器（简洁返回结果）
class MarkReadResponseSerializer(serializers.Serializer):
    """标记已读成功后的响应序列化器"""
    guideline_id = serializers.IntegerField()
    read_time = serializers.DateTimeField(format="%Y-%m-%d %H:%M:%S")
    total_read_count = serializers.IntegerField()  # 须知总阅读次数




class SafetyGuidelineViewSet(viewsets.ViewSet):
    queryset = SafetyGuideline.objects.filter(is_deleted=False)
    permission_classes = [IsAuthenticated]
    authentication_classes = [JWTAuthentication]

    def get_permissions(self):
        return [IsAuthenticated()]

    # -------------------------- 原有管理员方法：保留不变 --------------------------
    def list(self, request):
        queryset = SafetyGuideline.objects.filter(is_deleted=False)

        project_id = request.query_params.get('project_id')
        status = request.query_params.get('status')
        type = request.query_params.get('type')

        if project_id:
            try:
                project_id = int(project_id)
                queryset = queryset.filter(project_id=project_id)
            except ValueError:
                return Response({
                    "code": 400,
                    "message": "项目ID格式不正确。"
                }, status=status.HTTP_400_BAD_REQUEST)
        if status:
            queryset = queryset.filter(status=status)
        if type:
            queryset = queryset.filter(type=type)

        serializer = SafetyGuidelineSerializer(queryset, many=True, context={'request': request})
        return Response({
            "code": 200,
            "message": "查询成功",
            "data": serializer.data
        })

    def retrieve(self, request, pk=None):
        try:
            guideline = SafetyGuideline.objects.get(id=pk, is_deleted=False)
        except SafetyGuideline.DoesNotExist:
            return Response(
                {"code": 404, "message": "安全须知不存在或已删除"},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = SafetyGuidelineDetailSerializer(guideline, context={'request': request})
        return Response({
            "code": 200,
            "message": "查询成功",
            "data": serializer.data
        })

    @transaction.atomic
    def create(self, request):
        project_id = request.data.get('project')
        try:
            project = Project.objects.get(id=project_id, is_deleted=False)
        except Project.DoesNotExist:
            logger.error(f"关联项目验证失败：项目ID={project_id} 不存在或已删除")
            return Response(
                {"code": 400, "message": "关联的项目不存在或已删除"},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not hasattr(request.user, 'role') or request.user.role not in [1, 2]:
            return Response(
                {"code": 403, "message": "权限不足，仅项目经理和EHS专员可创建安全须知。"},
                status=status.HTTP_403_FORBIDDEN
            )

        guideline_data = {
            "title": request.data.get('title'),
            "project": project_id,
            "type": request.data.get('type'),
            "version": request.data.get('version', 'V1.0'),
            "status": request.data.get('status', 'draft'),
            "creator": request.user.id
        }
        guideline_serializer = SafetyGuidelineSerializer(
            data=guideline_data,
            context={'request': request}
        )
        if not guideline_serializer.is_valid():
            logger.error(f"主表数据验证失败：{guideline_serializer.errors}")
            return Response(
                {"code": 400, "message": "主表数据验证失败", "errors": guideline_serializer.errors},
                status=status.HTTP_400_BAD_REQUEST
            )
        guideline = guideline_serializer.save()

        clauses_data = request.data.get('clauses', [])
        for idx, clause in enumerate(clauses_data):
            clause_no = clause.get('clause_no', idx + 1)
            clause_serializer = SafetyClauseSerializer(data={
                "guideline": guideline.id,
                "clause_no": clause_no,
                "content": clause.get('content'),
                "is_required": clause.get('is_required', False)
            })
            if not clause_serializer.is_valid():
                logger.error(f"条款 {clause_no} 验证失败：{clause_serializer.errors}")
                return Response(
                    {"code": 400, "message": f"条款{clause_no}验证失败", "errors": clause_serializer.errors},
                    status=status.HTTP_400_BAD_REQUEST
                )
            clause_serializer.save()

        attachments = request.FILES.getlist('attachments')
        for file in attachments:
            file_name = file.name
            file_type = file_name.split('.')[-1].lower() if '.' in file_name else 'unknown'

            if file_type not in ['pdf', 'doc', 'docx']:
                logger.error(f"附件 {file_name} 类型错误：不支持{file_type}，仅允许pdf、word")
                return Response(
                    {"code": 400, "message": f"附件{file_name}类型不支持，仅允许pdf、word"},
                    status=status.HTTP_400_BAD_REQUEST
                )

            upload_dir = os.path.join(settings.MEDIA_ROOT, 'safety_attachments')
            os.makedirs(upload_dir, exist_ok=True)
            file_path_in_db = os.path.join('safety_attachments', file_name)
            full_file_path = os.path.join(settings.MEDIA_ROOT, file_path_in_db)

            with open(full_file_path, 'wb+') as destination:
                for chunk in file.chunks():
                    destination.write(chunk)

            attachment_serializer = SafetyAttachmentSerializer(data={
                "guideline": guideline.id,
                "file_name": file_name,
                "file_path": file_path_in_db,
                "file_type": file_type,
                "file_size": file.size // 1024
            }, context={'request': request})
            if not attachment_serializer.is_valid():
                logger.error(f"附件 {file_name} 验证失败：{attachment_serializer.errors}")
                return Response(
                    {"code": 400, "message": f"附件{file_name}验证失败", "errors": attachment_serializer.errors},
                    status=status.HTTP_400_BAD_REQUEST
                )
            attachment_serializer.save()

        logger.info(f"安全须知创建成功，ID={guideline.id}")
        return Response({
            "code": 201,
            "message": "安全须知创建成功",
            "data": {"id": guideline.id, "title": guideline.title}
        }, status=status.HTTP_201_CREATED)

    @transaction.atomic
    def update(self, request, pk=None):
        try:
            guideline = SafetyGuideline.objects.get(id=pk, is_deleted=False)
        except SafetyGuideline.DoesNotExist:
            return Response(
                {"code": 404, "message": "安全须知不存在或已删除"},
                status=status.HTTP_404_NOT_FOUND
            )

        if not hasattr(request.user, 'role') or (request.user.role != 1 and guideline.creator != request.user):
            return Response(
                {"code": 403, "message": "权限不足，仅创建者或项目经理可修改"},
                status=status.HTTP_403_FORBIDDEN
            )

        guideline_data = {
            "title": request.data.get('title', guideline.title),
            "project": request.data.get('project', guideline.project.id),
            "type": request.data.get('type', guideline.type),
            "version": request.data.get('version', guideline.version),
            "status": request.data.get('status', guideline.status),
            "creator": guideline.creator.id
        }
        guideline_serializer = SafetyGuidelineSerializer(
            guideline,
            data=guideline_data,
            context={'request': request}
        )
        if not guideline_serializer.is_valid():
            logger.error(f"更新主表数据验证失败：{guideline_serializer.errors}")
            return Response(
                {"code": 400, "message": "主表数据验证失败", "errors": guideline_serializer.errors},
                status=status.HTTP_400_BAD_REQUEST
            )
        guideline = guideline_serializer.save()

        if 'clauses' in request.data:
            SafetyClause.objects.filter(guideline=guideline).delete()
            clauses_data = request.data.get('clauses')
            for clause in clauses_data:
                clause_serializer = SafetyClauseSerializer(data={
                    "guideline": guideline.id,
                    "clause_no": clause.get('clause_no'),
                    "content": clause.get('content'),
                    "is_required": clause.get('is_required', False)
                })
                if not clause_serializer.is_valid():
                    logger.error(f"更新条款 {clause.get('clause_no')} 验证失败：{clause_serializer.errors}")
                    return Response(
                        {"code": 400, "message": f"条款{clause.get('clause_no')}验证失败",
                         "errors": clause_serializer.errors},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                clause_serializer.save()

        attachments = request.FILES.getlist('attachments')
        for file in attachments:
            file_name = file.name
            file_type = file_name.split('.')[-1].lower() if '.' in file_name else 'unknown'
            if file_type not in ['pdf', 'doc', 'docx']:
                logger.error(f"更新附件 {file_name} 类型错误：不支持{file_type}")
                return Response(
                    {"code": 400, "message": f"附件{file_name}类型不支持"},
                    status=status.HTTP_400_BAD_REQUEST
                )

            upload_dir = os.path.join(settings.MEDIA_ROOT, 'safety_attachments')
            os.makedirs(upload_dir, exist_ok=True)
            file_path_in_db = os.path.join('safety_attachments', file_name)
            full_file_path = os.path.join(settings.MEDIA_ROOT, file_path_in_db)

            with open(full_file_path, 'wb+') as destination:
                for chunk in file.chunks():
                    destination.write(chunk)

            attachment_serializer = SafetyAttachmentSerializer(data={
                "guideline": guideline.id,
                "file_name": file_name,
                "file_path": file_path_in_db,
                "file_type": file_type,
                "file_size": file.size // 1024
            }, context={'request': request})
            if not attachment_serializer.is_valid():
                logger.error(f"附件 {file_name} 验证失败：{attachment_serializer.errors}")
                return Response(
                    {"code": 400, "message": f"附件{file_name}验证失败", "errors": attachment_serializer.errors},
                    status=status.HTTP_400_BAD_REQUEST
                )
            attachment_serializer.save()

        return Response({
            "code": 200,
            "message": "安全须知更新成功",
            "data": {"id": guideline.id, "title": guideline.title}
        })

    def destroy(self, request, pk=None):
        try:
            guideline = SafetyGuideline.objects.get(id=pk, is_deleted=False)
        except SafetyGuideline.DoesNotExist:
            return Response(
                {"code": 404, "message": "安全须知不存在或已删除"},
                status=status.HTTP_404_NOT_FOUND
            )

        if not hasattr(request.user, 'role') or (request.user.role != 1 and guideline.creator != request.user):
            return Response(
                {"code": 403, "message": "权限不足，仅创建者或项目经理可删除"},
                status=status.HTTP_403_FORBIDDEN
            )

        guideline.is_deleted = True
        guideline.save()
        return Response({
            "code": 200,
            "message": "安全须知已删除"
        })

    # -------------------------- 新增：用户端核心接口 --------------------------
    @action(detail=False, methods=['get'], url_path='user-guidelines')
    def user_guidelines(self, request):
        """普通用户获取专属安全须知（含阅读状态），用于前端判断是否解锁签到"""
        now = timezone.now()
        user_relations = UserGuidelineRelation.objects.filter(
            Q(valid_until__isnull=True) | Q(valid_until__gt=now),  # Q对象移到最前面
            user=request.user,
            is_deleted=False,
            guideline__is_deleted=False,
            guideline__status='active',
            guideline__project__status__in=[1, 4]  # 项目：1=进行中，4=待验收
        ).select_related('guideline', 'guideline__project')

        serializer = UserGuidelineRelationSerializer(
            user_relations,
            many=True,
            context={'request': request}
        )

        all_read = all(rel.read_status == 'read' for rel in user_relations) if user_relations else True
        return Response({
            "code": 200,
            "message": "查询成功",
            "data": {
                "guidelines": serializer.data,
                "all_read": all_read
            }
        })

    @action(detail=True, methods=['post'], url_path='mark-read')
    def mark_read(self, request, pk=None):
        """普通用户标记某条安全须知为已读"""
        try:
            now = timezone.now()
            user_relation = UserGuidelineRelation.objects.get(
                Q(valid_until__isnull=True) | Q(valid_until__gt=now),  # 位置参数（放最前面）
                user=request.user,  # 关键字参数（放Q对象后面）
                guideline_id=pk,
                is_deleted=False,
                guideline__is_deleted=False,
                guideline__status='active'
            )

            if user_relation.read_status == 'read':
                return Response({
                    "code": 200,
                    "message": "该安全须知已标记为已读",
                    "data": {
                        "guideline_id": pk,
                        "read_time": user_relation.read_time.strftime("%Y-%m-%d %H:%M:%S")
                    }
                })

            with transaction.atomic():
                user_relation.read_status = 'read'
                user_relation.read_time = now
                user_relation.save()

                guideline = user_relation.guideline
                guideline.read_count += 1
                guideline.save()

            response_data = {
                "guideline_id": pk,
                "read_time": now,
                "total_read_count": guideline.read_count
            }
            serializer = MarkReadResponseSerializer(response_data)

            logger.info(f"用户{request.user.username}标记须知{pk}为已读")
            return Response({
                "code": 200,
                "message": "标记已读成功",
                "data": serializer.data
            })

        except UserGuidelineRelation.DoesNotExist:
            logger.warning(f"用户{request.user.username}操作无效须知{pk}")
            return Response(
                {"code": 404, "message": "须知未分配给你、已过期或已下架"},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            logger.error(f"标记须知{pk}已读失败：{str(e)}")
            return Response(
                {"code": 500, "message": f"操作失败：{str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    # -------------------------- 原有match方法：保留不变 --------------------------
    @action(detail=False, methods=['post'], url_path='match')
    def match(self, request):
        if not hasattr(request.user, 'role') or request.user.role not in [1, 2]:
            return Response(
                {"code": 403, "message": "权限不足，仅项目经理和EHS专员可进行匹配操作。"},
                status=status.HTTP_403_FORBIDDEN
            )

        data = request.data
        project_id = data.get('project_id')
        user_ids_raw = data.get('user_ids')
        guideline_ids_raw = data.get('guideline_ids')
        valid_hours = data.get('valid_hours')

        errors = {}
        project = None
        users = []
        guidelines = []

        if not isinstance(project_id, int) or project_id <= 0:
            errors['project_id'] = ['项目ID必须是一个正整数。']
        else:
            try:
                project = Project.objects.filter(id=project_id, is_deleted=False).first()
                if not project:
                    errors['project_id'] = ['指定的项目不存在或已删除。']
            except Exception:
                errors['project_id'] = ['项目ID格式不正确或数据库查询失败。']

        if not isinstance(user_ids_raw, list) or not user_ids_raw:
            errors['user_ids'] = ['用户ID列表不能为空且必须是数组。']
        elif not all(isinstance(uid, int) and uid > 0 for uid in user_ids_raw):
            errors['user_ids'] = ['用户ID列表中的所有元素都必须是正整数。']
        else:
            users = list(User.objects.filter(id__in=user_ids_raw))
            if len(users) != len(user_ids_raw):
                existing_user_ids = {u.id for u in users}
                missing_users = set(user_ids_raw) - existing_user_ids
                errors['user_ids'] = [f'以下用户ID不存在: {list(missing_users)}。']

        if not isinstance(guideline_ids_raw, list) or not guideline_ids_raw:
            errors['guideline_ids'] = ['安全须知ID列表不能为空且必须是数组。']
        elif not all(isinstance(gid, int) and gid > 0 for gid in guideline_ids_raw):
            errors['guideline_ids'] = ['安全须知ID列表中的所有元素都必须是正整数。']
        else:
            guidelines = list(SafetyGuideline.objects.filter(id__in=guideline_ids_raw, is_deleted=False))
            if len(guidelines) != len(guideline_ids_raw):
                existing_guideline_ids = {g.id for g in guidelines}
                missing_guidelines = set(guideline_ids_raw) - existing_guideline_ids
                errors['guideline_ids'] = [f'以下安全须知ID不存在或已删除: {list(missing_guidelines)}。']
            else:
                if project:
                    guidelines_not_in_project = [
                        g.id for g in guidelines if g.project_id != project.id
                    ]
                    if guidelines_not_in_project:
                        errors['guideline_ids'] = [f'安全须知ID {guidelines_not_in_project} 不属于项目ID {project.id}。']

        if not isinstance(valid_hours, int) or valid_hours < 0:
            errors['valid_hours'] = ['有效期小时数必须是非负整数。']

        if errors:
            return Response({
                "code": 400,
                "message": "请求参数验证失败。",
                "errors": errors
            }, status=status.HTTP_400_BAD_REQUEST)

        try:
            with transaction.atomic():
                relations_to_create = []
                now = timezone.now()

                existing_relations_counts = {}
                for user_obj in users:
                    for guideline_obj in guidelines:
                        key = (user_obj.id, guideline_obj.id)
                        count = UserGuidelineRelation.objects.filter(
                            user=user_obj,
                            guideline=guideline_obj,
                            is_deleted=False
                        ).count()
                        existing_relations_counts[key] = count

                for user_obj in users:
                    for guideline_obj in guidelines:
                        current_sequence = existing_relations_counts.get((user_obj.id, guideline_obj.id), 0) + 1

                        relation = UserGuidelineRelation(
                            user=user_obj,
                            guideline=guideline_obj,
                            valid_hours=valid_hours,
                            valid_until=now + timezone.timedelta(hours=valid_hours) if valid_hours > 0 else None,
                            send_status='sent',
                            read_status='unread',
                            confirm_status='confirmed',
                            confirm_scene='other',
                            read_time=now,
                            confirm_time=now,
                            last_send_time=now,
                            confirm_sequence=current_sequence,
                        )
                        relations_to_create.append(relation)

                UserGuidelineRelation.objects.bulk_create(relations_to_create)

            logger.info(f"成功匹配 {len(users)} 位用户与 {len(guidelines)} 条安全须知，项目ID: {project_id}")
            return Response({
                "code": 200,
                "message": f"成功匹配 {len(users)} 位用户与 {len(guidelines)} 条安全须知。",
                "data": {
                    "project_id": project_id,
                    "matched_users_count": len(users),
                    "matched_guidelines_count": len(guidelines)
                }
            }, status=status.HTTP_200_OK)

        except Exception as e:
            logger.exception(f"安全须知匹配过程中发生错误: {e}")
            return Response({
                "code": 500,
                "message": f"服务器内部错误：{str(e)}"
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
