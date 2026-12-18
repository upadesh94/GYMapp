import 'package:flutter/material.dart';
import '../../core/api_client.dart';
import '../../core/pulse_theme.dart';
import '../../core/pulse_widgets.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.api, required this.onSignedIn});

  final GymApiClient api;
  final VoidCallback onSignedIn;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _slugController = TextEditingController(text: 'iron-peak');
  final _emailController = TextEditingController(text: 'member@ironpeak.fit');
  final _passwordController = TextEditingController(text: 'DemoPass123!');
  final _mfaController = TextEditingController();

  bool _mfaRequired = false;
  bool _registerMode = false;
  bool _loading = false;
  String? _error;

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (_registerMode) {
        await widget.api.register(
          tenantSlug: _slugController.text.trim(),
          email: _emailController.text.trim(),
          password: _passwordController.text,
        );
        widget.onSignedIn();
        return;
      }

      final res = await widget.api.login(
        tenantSlug: _slugController.text.trim(),
        email: _emailController.text.trim(),
        password: _passwordController.text,
        mfaCode: _mfaController.text.trim(),
      );
      if (res['mfaRequired'] == true) {
        setState(() => _mfaRequired = true);
      } else {
        widget.onSignedIn();
      }
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  InputDecoration _fieldDecoration(String label) {
    return InputDecoration(
      labelText: label,
      labelStyle: const TextStyle(color: PulseColors.textMuted),
      filled: true,
      fillColor: PulseColors.background,
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: PulseColors.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: PulseColors.pink),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(22),
            child: Container(
              padding: const EdgeInsets.all(24),
              decoration: pulseCardDecoration(radius: 26),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const PulseLogoMark(fontSize: 20),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: PulseColors.pink.withOpacity(0.15),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: PulseColors.pink.withOpacity(0.35),
                          ),
                        ),
                        child: const Text(
                          'GymApp',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: PulseColors.pink,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Member & Trainer Smart Portal',
                    style: TextStyle(color: PulseColors.textMuted, fontSize: 13),
                  ),
                  const SizedBox(height: 22),
                  TextField(
                    controller: _slugController,
                    decoration: _fieldDecoration('Gym Slug (e.g. iron-peak)'),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _emailController,
                    decoration: _fieldDecoration('Email'),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _passwordController,
                    obscureText: true,
                    decoration: _fieldDecoration('Password'),
                  ),
                  if (_mfaRequired) ...[
                    const SizedBox(height: 12),
                    TextField(
                      controller: _mfaController,
                      decoration: _fieldDecoration('TOTP MFA Code'),
                    ),
                  ],
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      _error!,
                      style: const TextStyle(color: Colors.redAccent, fontSize: 12),
                    ),
                  ],
                  const SizedBox(height: 18),
                  Container(
                    decoration: BoxDecoration(
                      gradient: PulseColors.primaryGradient,
                      borderRadius: BorderRadius.circular(14),
                      boxShadow: [
                        BoxShadow(
                          color: PulseColors.pink.withOpacity(0.28),
                          blurRadius: 16,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: ElevatedButton(
                      onPressed: _loading ? null : _submit,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.transparent,
                        shadowColor: Colors.transparent,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      child: Text(
                        _registerMode ? 'Register Member' : 'Sign In',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  ),
                  const SizedBox(height: 6),
                  TextButton(
                    onPressed: () => setState(() => _registerMode = !_registerMode),
                    child: Text(
                      _registerMode
                          ? 'Already a member? Sign in'
                          : 'New member? Create account',
                      style: const TextStyle(color: PulseColors.peach, fontSize: 12.5),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
