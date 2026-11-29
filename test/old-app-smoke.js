import http from 'k6/http';
import { check } from 'k6';


function requireEnv(name) {
  const value = __ENV[name];
  if (!value) {
    throw new Error('Missing setting ' + name + '. Pass it with -e "' + name + '=..."');
  }
  return value;
}

const BASE_URL = requireEnv('BASE_URL');
const LOGIN_EMAIL = requireEnv('LOGIN_EMAIL');
const LOGIN_PASSWORD = requireEnv('LOGIN_PASSWORD');

const LOGIN_URL = BASE_URL + '/tokens';
const ROOMS_URL = BASE_URL + '/rooms';

export const options = {
  vus: 1,         
  iterations: 5,  
  thresholds: {
    'http_req_failed{name:rooms}': ['rate==0'],
  },
};

export function setup() {
  const loginBody = JSON.stringify({
    email: LOGIN_EMAIL,
    password: LOGIN_PASSWORD,
  });

  const loginParams = {
    headers: { 'Content-Type': 'application/json' },
    tags: { name: 'login' },
  };

  const loginResponse = http.post(LOGIN_URL, loginBody, loginParams);

  if (loginResponse.status !== 201) {
    throw new Error(
      'Login failed with status ' + loginResponse.status +
      '. Is the app up, and are the email and password right?'
    );
  }

  const token = loginResponse.body.trim();
  if (!token) {
  throw new Error('Login response had no token. Body was: ' + loginResponse.body);
  }
  return { token: token };
}

function getRooms(response) {
  if (response.status !== 200) {
    return null;
  }

  const body = response.json();
  if (!Array.isArray(body)) {
    return null;
  }

  return body;
}

function statusIs200(response) {
  return response.status === 200;
}

function bodyIsAList(response) {
  return getRooms(response) !== null;
}

function listHasAtLeastOneRoom(response) {
  const rooms = getRooms(response);
  if (rooms === null) {
    return false;
  }
  return rooms.length > 0;
}

function everyRoomHasField(response, fieldName, expectedType) {
  const rooms = getRooms(response);
  if (rooms === null) {
    return false;
  }

  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    if (typeof room[fieldName] !== expectedType) {
      return false;
    }
  }

  return true;
}

function everyRoomHasNumberId(response) {
  return everyRoomHasField(response, 'id', 'number');
}

function everyRoomHasStringName(response) {
  return everyRoomHasField(response, 'name', 'string');
}

function everyRoomHasNumberCapacity(response) {
  return everyRoomHasField(response, 'capacity', 'number');
}

function everyRoomHasTablesList(response) {
  const rooms = getRooms(response);
  if (rooms === null) {
    return false;
  }

  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    if (!Array.isArray(room.tables)) {
      return false;
    }
  }

  return true;
}


export default function (data) {
  const params = {
    headers: { Authorization: 'Bearer ' + data.token },
    tags: { name: 'rooms' },
  };

  const response = http.get(ROOMS_URL, params);

  check(response, {
    'status is 200': statusIs200,
    'body is a list': bodyIsAList,
    'list has at least one room': listHasAtLeastOneRoom,
    'every room has id (number)': everyRoomHasNumberId,
    'every room has name (string)': everyRoomHasStringName,
    'every room has capacity (number)': everyRoomHasNumberCapacity,
    'every room has tables (list)': everyRoomHasTablesList,
  });
}