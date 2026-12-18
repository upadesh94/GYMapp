import 'dart:convert';
import 'package:http/http.dart' as http;

class AuthSession {
  AuthSession({
    required this.accessToken,
    required this.refreshToken,
    required this.userId,
    required this.tenantId,
    required this.role,
    required this.email,
  });

  final String accessToken;
  final String refreshToken;
  final String userId;
  final String tenantId;
  final String role;
  final String email;

  factory AuthSession.fromJson(Map<String, dynamic> json) {
    final user = json['user'] as Map<String, dynamic>;
    return AuthSession(
      accessToken: json['accessToken'] as String,
      refreshToken: json['refreshToken'] as String,
      userId: user['userId'] as String,
      tenantId: user['tenantId'] as String,
      role: user['role'] as String,
      email: user['email'] as String,
    );
  }
}

class GymApiClient {
  GymApiClient({
    this.baseUrl = const String.fromEnvironment(
      'API_BASE_URL',
      defaultValue: 'http://localhost:3000/api/v1',
    ),
  });

  final String baseUrl;
  AuthSession? session;

  Map<String, String> _headers({String? idempotencyKey}) {
    final headers = <String, String>{'Content-Type': 'application/json'};
    if (session != null) {
      headers['Authorization'] = 'Bearer ${session!.accessToken}';
    }
    if (idempotencyKey != null) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    return headers;
  }

  Future<dynamic> _request(
    String method,
    String path, {
    Object? body,
    String? idempotencyKey,
  }) async {
    final uri = Uri.parse('$baseUrl$path');
    final headers = _headers(idempotencyKey: idempotencyKey);
    late http.Response res;

    switch (method) {
      case 'GET':
        res = await http.get(uri, headers: headers);
        break;
      case 'POST':
        res = await http.post(uri, headers: headers, body: jsonEncode(body ?? {}));
        break;
      case 'PATCH':
        res = await http.patch(uri, headers: headers, body: jsonEncode(body ?? {}));
        break;
      case 'DELETE':
        res = await http.delete(uri, headers: headers);
        break;
      default:
        throw UnsupportedError('Unsupported method $method');
    }

    if (res.statusCode >= 400) {
      final err = jsonDecode(res.body) as Map<String, dynamic>;
      throw Exception(err['message'] ?? 'Request failed (${res.statusCode})');
    }
    return res.body.isEmpty ? null : jsonDecode(res.body);
  }

  Future<Map<String, dynamic>> login({
    required String tenantSlug,
    required String email,
    required String password,
    String? mfaCode,
  }) async {
    final data = await _request('POST', '/auth/login', body: {
      'tenantSlug': tenantSlug,
      'email': email,
      'password': password,
      if (mfaCode != null && mfaCode.isNotEmpty) 'mfaCode': mfaCode,
    }) as Map<String, dynamic>;

    if (data['mfaRequired'] != true) {
      session = AuthSession.fromJson(data);
    }
    return data;
  }

  Future<AuthSession> register({
    required String tenantSlug,
    required String email,
    required String password,
  }) async {
    final data = await _request('POST', '/auth/register', body: {
      'tenantSlug': tenantSlug,
      'email': email,
      'password': password,
    }) as Map<String, dynamic>;
    session = AuthSession.fromJson(data);
    return session!;
  }

  Future<Map<String, dynamic>> getAccessPass() async =>
      await _request('GET', '/access/pass') as Map<String, dynamic>;

  Future<List<dynamic>> getLocations() async =>
      await _request('GET', '/locations') as List<dynamic>;

  Future<List<dynamic>> getLocationClasses(String locationId) async =>
      await _request('GET', '/locations/$locationId/classes') as List<dynamic>;

  Future<Map<String, dynamic>> bookClass(String scheduleId) async =>
      await _request('POST', '/classes/$scheduleId/bookings')
          as Map<String, dynamic>;

  Future<Map<String, dynamic>> cancelBooking(String bookingId) async =>
      await _request('DELETE', '/bookings/$bookingId') as Map<String, dynamic>;

  Future<List<dynamic>> getMyBookings() async =>
      await _request('GET', '/bookings/me') as List<dynamic>;

  Future<List<dynamic>> getClassRoster(String scheduleId) async =>
      await _request('GET', '/classes/$scheduleId/roster') as List<dynamic>;

  Future<void> markAttendance(String bookingId, String status) async {
    await _request('PATCH', '/bookings/$bookingId/attendance', body: {
      'status': status,
    });
  }

  Future<List<dynamic>> getPlans() async =>
      await _request('GET', '/plans') as List<dynamic>;

  Future<List<dynamic>> getMySubscriptions() async =>
      await _request('GET', '/subscriptions/me') as List<dynamic>;

  Future<Map<String, dynamic>> subscribe(
    String planId,
    String paymentMethodToken,
    String idempotencyKey,
  ) async =>
      await _request(
        'POST',
        '/subscriptions',
        idempotencyKey: idempotencyKey,
        body: {
          'planId': planId,
          'paymentMethodToken': paymentMethodToken,
        },
      ) as Map<String, dynamic>;

  Future<void> freezeSubscription(
    String subscriptionId,
    DateTime start,
    DateTime end,
  ) async {
    await _request('POST', '/subscriptions/$subscriptionId/freeze', body: {
      'freezeStart': start.toUtc().toIso8601String(),
      'freezeEnd': end.toUtc().toIso8601String(),
    });
  }

  Future<Map<String, dynamic>> exportPrivacyData() async =>
      await _request('GET', '/privacy/export') as Map<String, dynamic>;
}
