import React, { useState } from 'react';
import { Compass, Lock, Mail, AlertCircle, ArrowLeft } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await login(email, password);
    } catch (err) {
      console.error('Login failed:', err);
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        setError('Invalid admin credentials. Please verify your email and password.');
      } else {
        setError(err.message || 'Login failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Accent Gradients */}
      <div className="absolute -top-40 -right-40 w-96 h-96 bg-safari-800/40 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-savanna-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="flex justify-center mb-4">
          <div className="w-14 h-14 rounded-2xl bg-savanna-500 flex items-center justify-center text-safari-950 font-black shadow-xl shadow-savanna-500/20">
            <Compass className="w-8 h-8 stroke-[2.5]" />
          </div>
        </div>
        <h2 className="text-center text-2xl font-black text-white font-serif tracking-tight">
          Wild Safari Tours
        </h2>
        <p className="mt-1 text-center text-xs font-semibold tracking-wider uppercase text-savanna-400">
          Operator & Staff Management Portal
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10 px-4">
        <div className="bg-stone-800/80 backdrop-blur-xl py-8 px-6 sm:px-10 shadow-2xl rounded-3xl border border-stone-700/60">
          <form className="space-y-5" onSubmit={handleSubmit}>
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-300 mb-1.5">
                Staff Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-3 text-stone-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@wildsafaritours.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-stone-900/80 border border-stone-700 text-white placeholder-stone-500 text-sm focus:outline-none focus:ring-2 focus:ring-savanna-500/50 focus:border-savanna-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3 text-stone-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-stone-900/80 border border-stone-700 text-white placeholder-stone-500 text-sm focus:outline-none focus:ring-2 focus:ring-savanna-500/50 focus:border-savanna-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center items-center py-3 px-4 rounded-xl text-sm font-bold text-stone-950 bg-savanna-500 hover:bg-savanna-400 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-savanna-500 shadow-lg shadow-savanna-500/20 disabled:opacity-50 transition"
            >
              {loading ? 'Authenticating...' : 'Sign In to Operations Portal'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-stone-700/60 text-center">
            <a
              href="/"
              className="inline-flex items-center gap-2 text-xs font-semibold text-stone-400 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Return to Public Website
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
