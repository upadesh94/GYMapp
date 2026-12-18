import 'package:shared_preferences/shared_preferences.dart';

/// Persists the 12-hour HMAC-signed offline pass token locally so members
/// can check in at turnstiles even during brief cellular connectivity drops.
class OfflinePassStore {
  static const _tokenKey = 'gymapp_offline_pass_token';
  static const _expiryKey = 'gymapp_offline_pass_expiry_epoch';

  Future<void> saveOfflinePass(String token, int ttlSeconds) async {
    final prefs = await SharedPreferences.getInstance();
    final expiresAt = DateTime.now().millisecondsSinceEpoch ~/ 1000 + ttlSeconds;
    await prefs.setString(_tokenKey, token);
    await prefs.setInt(_expiryKey, expiresAt);
  }

  Future<String?> getValidOfflinePass() async {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString(_tokenKey);
    final expiresAt = prefs.getInt(_expiryKey) ?? 0;
    final nowSec = DateTime.now().millisecondsSinceEpoch ~/ 1000;

    if (token == null || nowSec >= expiresAt) {
      return null;
    }
    return token;
  }
}
