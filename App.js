// CallMeBack - App.js - Expo React Native
import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, Alert, StyleSheet, AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

// >>> PUT YOUR KEYS HERE <<<
const SUPABASE_URL = "https://vsgckdodhqibawwfzbmz.supabase.co";

const SUPABASE_KEY = "sb_publishable_FN6G_8sTFoQLt90BnkgkiA_VHP3Riww";

export default function App() {
  const [myPhone, setMyPhone] = useState('');
  const [myName, setMyName] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);
  const [toPhone, setToPhone] = useState('');
  const [message, setMessage] = useState('');
  const [inbox, setInbox] = useState([]);
  const [outbox, setOutbox] = useState([]);
  const [friendStatus, setFriendStatus] = useState('');

  // 1. WHEN APP OPENS - I AM ONLINE! Check my inbox
  async function goOnline(phone, name) {
    await supabase.from('users').upsert({ id: phone, phone, name, is_online: true, last_seen: new Date().toISOString() });
    // Check if anyone left me a message while I was OFF
    const { data } = await supabase.from('callbacks').select('*').eq('to_phone', phone).eq('status', 'waiting');
    if (data && data.length > 0) {
      Alert.alert("📞 CallMeBack!", `You missed ${data.length} call(s) while you were OFF!\n\n` + data.map(d => `${d.from_name} (${d.from_phone}): ${d.message}`).join('\n\n'));
      // Mark as delivered
      for (let d of data) {
        await supabase.from('callbacks').update({ status: 'delivered' }).eq('id', d.id);
        // Tell the caller: He's ON now!
        Alert.alert("We told " + d.from_name + " that you are now ON");
      }
    }
    loadAll(phone);
  }

  async function loadAll(phone) {
    const { data: inb } = await supabase.from('callbacks').select('*').eq('to_phone', phone).order('created_at', { ascending: false });
    const { data: outb } = await supabase.from('callbacks').select('*').eq('from_phone', phone).order('created_at', { ascending: false });
    setInbox(inb || []); setOutbox(outb || []);
  }

  // 2. WHEN APP CLOSES / PHONE OFF - I AM OFFLINE
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (myPhone && state !== 'active') {
        await supabase.from('users').update({ is_online: false, last_seen: new Date().toISOString() }).eq('phone', myPhone);
      }
      if (myPhone && state === 'active') goOnline(myPhone, myName);
    });
    return () => sub.remove();
  }, [myPhone]);

  // 3. CHECK IF FRIEND IS ON OR OFF
  async function checkFriend() {
    if (!toPhone) return Alert.alert("Enter friend's number");
    const { data } = await supabase.from('users').select('*').eq('phone', toPhone).single();
    if (!data) { setFriendStatus('❓ Friend has not installed CallMeBack yet. Invite him.'); return; }
    if (data.is_online) setFriendStatus(`✅ ${data.name} is ON NOW - Just call normally!`);
    else setFriendStatus(`📴 ${data.name} is OFF / No Network. Last seen: ${new Date(data.last_seen).toLocaleString()}. Leave a CallMeBack message below.`);
  }

  // 4. LEAVE A CALLBACK MESSAGE
  async function leaveMessage() {
    if (!toPhone || !message) return Alert.alert("Enter number and message");
    // If he already has waiting message from you, increase count
    const { data: existing } = await supabase.from('callbacks').select('*').eq('from_phone', myPhone).eq('to_phone', toPhone).eq('status', 'waiting').single();
    if (existing) {
      await supabase.from('callbacks').update({ call_count: existing.call_count + 1, message, created_at: new Date().toISOString() }).eq('id', existing.id);
    } else {
      await supabase.from('callbacks').insert([{ from_phone: myPhone, from_name: myName, to_phone: toPhone, message, call_count: 1 }]);
    }
    Alert.alert("✅ Saved!", "When " + toPhone + " switches ON, he will get your message instantly. And you will get 'He is ON now' alert.");
    setMessage(''); loadAll(myPhone);
  }

  if (!loggedIn) {
    return (
      <View style={styles.container}>
        <Text style={styles.logo}>📞 CallMeBack</Text>
        <Text style={styles.sub}>Never Miss A Call Again. Even When Phone Is OFF.</Text>
        <TextInput style={styles.input} placeholder="Your Name e.g. Kwame" value={myName} onChangeText={setMyName} />
        <TextInput style={styles.input} placeholder="Your Phone e.g. 0241234567" keyboardType="phone-pad" value={myPhone} onChangeText={setMyPhone} />
        <TouchableOpacity style={styles.btn} onPress={async () => {
          if (!myPhone || !myName) return Alert.alert("Enter name + phone");
          await AsyncStorage.setItem('phone', myPhone); await AsyncStorage.setItem('name', myName);
          setLoggedIn(true); goOnline(myPhone, myName);
        }}><Text style={styles.btnText}>START - GO ONLINE</Text></TouchableOpacity>
        <Text style={{ marginTop: 20, color: '#666', textAlign: 'center' }}>How it works:{"\n"}1. Friend installs CallMeBack{"\n"}2. You check if he's ON or OFF{"\n"}3. If OFF, leave message{"\n"}4. When he comes ON, he sees it!</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.logo}>📞 CallMeBack</Text>
      <Text style={styles.sub}>Hi {myName} ({myPhone}) - You are ONLINE 🟢</Text>

      <Text style={styles.title}>1. Check Friend</Text>
      <TextInput style={styles.input} placeholder="Friend's Phone Number" keyboardType="phone-pad" value={toPhone} onChangeText={setToPhone} />
      <TouchableOpacity style={[styles.btn, { backgroundColor: '#0ea5e9' }]} onPress={checkFriend}><Text style={styles.btnText}>CHECK IF HE'S ON OR OFF</Text></TouchableOpacity>
      {friendStatus ? <Text style={styles.status}>{friendStatus}</Text> : null}

      <Text style={styles.title}>2. Leave CallBack Message</Text>
      <TextInput style={styles.input} placeholder="e.g. Call me back, it's about the shop, urgent!" value={message} onChangeText={setMessage} multiline />
      <TouchableOpacity style={styles.btn} onPress={leaveMessage}><Text style={styles.btnText}>LEAVE MESSAGE FOR WHEN HE'S ON</Text></TouchableOpacity>

      <Text style={styles.title}>📥 People Who Called You While OFF ({inbox.length})</Text>
      <FlatList data={inbox} keyExtractor={i => String(i.id)} renderItem={({ item }) => (
        <View style={styles.card}><Text><Text style={{ fontWeight: 'bold' }}>{item.from_name} ({item.from_phone})</Text> called {item.call_count}x</Text><Text>{item.message}</Text><Text style={{ color: item.status === 'waiting' ? 'red' : 'green' }}>Status: {item.status} - {new Date(item.created_at).toLocaleString()}</Text></View>
      )} />
      <Text style={styles.title}>📤 You Left For Others ({outbox.length})</Text>
      <FlatList data={outbox} keyExtractor={i => String(i.id)} renderItem={({ item }) => (
        <View style={styles.card}><Text>To: {item.to_phone} - {item.message}</Text><Text>Status: {item.status} {item.status === 'delivered' ? '✅ He is ON now!' : '⏳ Waiting for him to come ON'}</Text></View>
      )} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f0f9ff', paddingTop: 50 },
  logo: { fontSize: 30, fontWeight: 'bold', textAlign: 'center', color: '#0369a1' },
  sub: { textAlign: 'center', color: '#666', marginBottom: 16 },
  title: { fontWeight: 'bold', fontSize: 16, marginTop: 16, marginBottom: 6 },
  input: { backgroundColor: 'white', padding: 14, borderRadius: 10, marginBottom: 8, borderWidth: 1, borderColor: '#ddd' },
  btn: { backgroundColor: '#0369a1', padding: 16, borderRadius: 10, alignItems: 'center', marginBottom: 8 },
  btnText: { color: 'white', fontWeight: 'bold' },
  status: { backgroundColor: '#fef9c3', padding: 12, borderRadius: 10, marginTop: 8 },
  card: { backgroundColor: 'white', padding: 12, borderRadius: 10, marginBottom: 8 }
});