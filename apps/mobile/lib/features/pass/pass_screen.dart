import 'dart:async';
import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../core/api_client.dart';
import '../../core/offline_pass_store.dart';
import '../../core/pulse_theme.dart';

class PassScreen extends StatefulWidget {
  const PassScreen({super.key, required this.api});

  final GymApiClient api;

  @override
  State<PassScreen> createState() => _PassScreenState();
}

class _PassScreenState extends State<PassScreen> {
  final _offlineStore = OfflinePassStore();
  String? _qrToken;
  bool _usingOffline = false;
  int _secondsLeft = 30;
  Timer? _timer;
  String? _error;

  @override
  void initState() {
    super.initState();
    _refreshPass();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (_secondsLeft <= 1) {
        _refreshPass();
      } else if (mounted) {
        setState(() => _secondsLeft--);
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _refreshPass() async {
    try {
      final pass = await widget.api.getAccessPass();
      await _offlineStore.saveOfflinePass(
        pass['offlineToken'] as String,
        pass['offlineExpiresInSeconds'] as int,
      );
      if (mounted) {
        setState(() {
          _qrToken = pass['qrToken'] as String;
          _usingOffline = false;
          _secondsLeft = (pass['expiresInSeconds'] as int?) ?? 30;
          _error = null;
        });
      }
    } catch (e) {
      final cached = await _offlineStore.getValidOfflinePass();
      if (mounted) {
        setState(() {
          if (cached != null) {
            _qrToken = cached;
            _usingOffline = true;
            _secondsLeft = 30;
            _error = null;
          } else {
            _error = e.toString();
          }
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 110),
        children: [
          const Text(
            'Access Pass & Progress',
            style: TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w800,
              color: Colors.white,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'Contactless turnstile QR + daily readiness telemetry',
            style: TextStyle(fontSize: 12.5, color: PulseColors.textMuted),
          ),
          const SizedBox(height: 18),
          Container(
            padding: const EdgeInsets.all(22),
            decoration: pulseCardDecoration(radius: 24),
            child: Column(
              children: [
                Text(
                  _usingOffline ? 'Offline Cached Pass Active' : 'Live Access Pass',
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  _usingOffline
                      ? 'Connectivity dropped — 12h cryptographic pass ready'
                      : 'Rotates automatically in ${_secondsLeft}s',
                  style: const TextStyle(
                    fontSize: 12.5,
                    color: PulseColors.peach,
                  ),
                ),
                const SizedBox(height: 20),
                if (_qrToken != null)
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      boxShadow: [
                        BoxShadow(
                          color: PulseColors.pink.withOpacity(0.22),
                          blurRadius: 24,
                        ),
                      ],
                    ),
                    child: QrImageView(
                      data: _qrToken!,
                      size: 205,
                    ),
                  ),
                if (_error != null) ...[
                  const SizedBox(height: 14),
                  Text(_error!, style: const TextStyle(color: Colors.redAccent)),
                ],
                const SizedBox(height: 18),
                OutlinedButton.icon(
                  onPressed: _refreshPass,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: const BorderSide(color: PulseColors.pink),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 12,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  icon: const Icon(Icons.refresh, color: PulseColors.pink),
                  label: const Text('Refresh Pass'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(18),
            decoration: pulseCardDecoration(radius: 22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  '7-Day Consistency Streak',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    for (final day in ['M', 'T', 'W', 'T', 'F', 'S', 'S'])
                      Container(
                        width: 36,
                        height: 44,
                        decoration: BoxDecoration(
                          gradient: day == 'S'
                              ? null
                              : PulseColors.primaryGradient,
                          color: day == 'S' ? PulseColors.surfaceAlt : null,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        alignment: Alignment.center,
                        child: Text(
                          day,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: Colors.white,
                          ),
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
