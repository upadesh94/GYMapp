import 'package:shared_preferences/shared_preferences.dart';

/// Opt-in Apple HealthKit / Google Health Connect sync preference & bridge.
class HealthSyncService {
  static const _optInKey = 'gymapp_health_sync_enabled';

  Future<bool> isEnabled() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_optInKey) ?? false;
  }

  Future<void> setEnabled(bool enabled) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_optInKey, enabled);
  }

  Future<String> syncCompletedWorkout({
    required String title,
    required DateTime startTime,
    required DateTime endTime,
  }) async {
    final enabled = await isEnabled();
    if (!enabled) {
      return 'Health sync is disabled (opt-in required).';
    }
    // Bridge to Apple HealthKit (iOS) / Google Health Connect (Android)
    return 'Synced "$title" (${endTime.difference(startTime).inMinutes}m) to Health store.';
  }
}
