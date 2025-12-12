# utils/map_service.py
import requests
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured


class TencentMapService:
    """腾讯地图API公共服务类，封装所有地图相关操作"""
    API_BASE_URL = "https://apis.map.qq.com/ws/"

    def __init__(self):
        # 从settings获取API Key，未配置则抛出异常
        self.api_key = settings.TENCENT_MAP_KEY
        if not self.api_key:
            raise ImproperlyConfigured("请在settings.py中配置TENCENT_MAP_KEY")

    def calculate_distance(self, from_lng, from_lat, to_lng, to_lat):
        """
        计算两点之间的直线距离（米）
        :param from_lng: 起点经度
        :param from_lat: 起点纬度
        :param to_lng: 终点经度
        :param to_lat: 终点纬度
        :return: 距离（米）或None（失败）
        """
        print(f"TencentMapService.calculate_distance 被调用:")
        print(f"  from_lng: {from_lng} (type: {type(from_lng)})")
        print(f"  from_lat: {from_lat} (type: {type(from_lat)})")
        print(f"  to_lng: {to_lng} (type: {type(to_lng)})")
        print(f"  to_lat: {to_lat} (type: {type(to_lat)})")
        
        # 使用腾讯地图距离矩阵API的正确端点
        url = f"{self.API_BASE_URL}distance/v1/matrix"
        
        # 构建请求体数据
        data = {
            "key": self.api_key,
            "from": f"{from_lat},{from_lng}",  # 腾讯地图要求 lat,lng 格式
            "to": f"{to_lat},{to_lng}",      # 同上
            "mode": "driving"  # 使用驾车模式计算距离
        }
        
        headers = {
            "Content-Type": "application/json"
        }
        
        print(f"API请求URL: {url}")
        print(f"API请求数据: {data}")
        
        try:
            # 使用POST方法发送请求
            response = requests.post(url, headers=headers, json=data)
            print(f"API响应状态码: {response.status_code}")
            
            result = response.json()
            print(f"API响应结果: {result}")
            
            if result.get("status") == 0:
                # 提取距离信息 - 腾讯地图API返回的结构是 result.rows[0].elements[0].distance
                rows = result.get("result", {}).get("rows", [])
                if rows and len(rows) > 0:
                    elements = rows[0].get("elements", [])
                    if elements and len(elements) > 0:
                        distance = elements[0].get("distance", 0)
                        print(f"计算成功，距离: {distance}米")
                        return distance
                    else:
                        print("API返回结果中没有elements信息")
                        return None
                else:
                    print("API返回结果中没有rows信息")
                    return None
            else:
                print(f"API返回错误状态: {result.get('status')}, 消息: {result.get('message', '未知错误')}")
                return None
        except Exception as e:
            print(f"距离计算失败：{str(e)}")
            import traceback
            print(traceback.format_exc())
            return None

    def reverse_geocoder(self, lng, lat):
        """
        逆地址解析（经纬度→地址）
        :param lng: 经度
        :param lat: 纬度
        :return: 地址信息字典或None
        """
        url = f"{self.API_BASE_URL}geocoder/v1/"
        params = {
            "key": self.api_key,
            "location": f"{lat},{lng}",  # 注意腾讯地图参数是lat在前，lng在后
            "get_poi": 0  # 不返回POI
        }
        try:
            response = requests.get(url, params=params)
            result = response.json()
            return result if result.get("status") == 0 else None
        except Exception as e:
            print(f"逆地址解析失败：{str(e)}")
            return None

