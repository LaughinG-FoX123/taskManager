import cookieParser from 'cookie-parser'
import express from 'express'
import bcrypt from 'bcryptjs'
import JWT from 'jsonwebtoken'
import { db, Users, Tasks } from './models.js'
import { where } from 'sequelize'

const app = express()
const SECRET_KEY = 'vafurahlNuyvablkVEt82o3r8yeervcjasjnccbYEVebe283bdosnbvgai2fgy8wibn'

app.set('view engine', 'ejs')
app.use(express.urlencoded())
app.use(cookieParser())
app.use(express.static('./assets'))
app.use(express.json())

// Регистрация
app.get('/registration', (req, res) => {
  res.render('registration', { error: null })
})

app.post('/registration', async (req, res) => {
  try {
    const { username, password } = req.body
    const hashedPassword = await bcrypt.hash(password, 10)

    await Users.create({
      name: username,
      password: hashedPassword,
    })
    res.redirect('/login')
  }
  catch (e) {
    e.message === 'Validation error'
      ? res.render('registration', { error: 'Пользоваетль с таким именем уже существует' })
      : res.render('registration', { error: e.message })
  }
})

// Авторизация
app.get('/login', (req, res) => {
  res.render('login', { error: null })
})

app.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body
    const user = await Users.findOne({ where: { name: username } })
    if (!user) {
      return res.render('login', { error: 'Неправильное имя или пароль' })
    }
    const isPassValid = await bcrypt.compare(password, user.password)

    const token = JWT.sign({ id: user.id }, SECRET_KEY, { expiresIn: '10h' })
    res.cookie('token', token, { httpOnly: true })

    if (!isPassValid)
      return res.render('login', { error: 'Неправильное имя или пароль' })

    res.redirect('/')
  }
  catch (e) {
    res.render('login', { error: 'Ошибка сервера. ' + e.message })
  }
})

// ВЫХОД ИЗ АККАУНТА
app.get('/logout', (req, res) => {
  res.clearCookie('token')
  res.redirect('/login')
})

// Проверка авторизации
function checkAuth(req, res, next) {
  const token = req.cookies.token
  console.log(token)
  if (!token) {
    return res.redirect('/login')
  }
  try {
    const decoded = JWT.verify(token, SECRET_KEY)
    req.userId = decoded.id
    next()
  }
  catch (e) {
    console.log(e)

    res.redirect('/login')
  }
}

// Главная страница
app.get('/', checkAuth, async (req, res) => {
  try {
    const user = await Users.findByPk(req.userId)

    const tasks = await Tasks.findAll({
      where: { userId: req.userId },
      order: [['startTime', 'ASC']],
    })

    // Статистика выполнения задач
    const totalTasks = tasks.length
    const completedTasks = tasks.filter(task => task.completed === true).length
    const pendingTasks = totalTasks - completedTasks
    const completionRate = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100)

    res.render('index', {
      user: user,
      tasks: tasks,
      stats: {
        total: totalTasks,
        completed: completedTasks,
        pending: pendingTasks,
        rate: completionRate,
      },
    })
  }
  catch (error) {
    console.error(error)
    res.status(500).send('Ошибка загрузки задач')
  }
})

// Создать задачу
app.get('/createTask', checkAuth, (req, res) => {
  res.render('createTask')
})

app.post('/createTask', checkAuth, async (req, res) => {
  const { title, description, startTime, priority } = req.body

  try {
    // Проверка: дата не может быть в прошлом
    if (startTime && new Date(startTime) < new Date()) {
      return res.status(400).send('Дата начала не может быть в прошлом')
    }

    await Tasks.create({
      title: title,
      description: description,
      startTime: startTime ? new Date(startTime) : null,
      priority: priority,
      userId: req.userId,
    })
    res.redirect('/')
  }
  catch (error) {
    console.error('Ошибка создания задачи:', error)
    res.status(500).send('Ошибка при создании задачи: ' + error.message)
  }
})

// Удалить задачу
app.delete('/delete/:id', checkAuth, async (req, res) => {
  try {
    const taskId = req.params.id

    const task = await Tasks.findOne({ where: {
      id: taskId,
      userId: req.userId,
    } })

    if (!task) {
      return res.status(404).json({ error: 'Задача не найдена' })
    }

    await task.destroy()
    res.json({ message: 'Задача удалена' })
  }
  catch (error) {
    res.status(500).json({ error: 'Ошибка удаления' })
  }
})

// Редактировать задачу
app.get('/editTask/:id', checkAuth, async (req, res) => {
  try {
    const taskId = req.params.id
    const task = await Tasks.findOne({ where: {
      userId: req.userId,
      id: taskId,
    } })

    if (!task) {
      return res.status(404).send('Задача не найдена')
    }

    res.render('editTask', { task: task })
  }
  catch (error) {
    console.error(error)

    res.status(500).send('Ошибка загрузки задачи')
  }
})

app.post('/editTask/:id', checkAuth, async (req, res) => {
  try {
    const taskId = req.params.id
    const { title, description, startTime, priority } = req.body

    // Проверка: дата не может быть в прошлом
    if (startTime && new Date(startTime) < new Date()) {
      return res.status(400).send('Дата начала не может быть в прошлом')
    }

    const task = await Tasks.findOne({ where: {
      userId: req.userId,
      id: taskId,
    } })

    if (!task) {
      return res.status(404).send('Задача не найдена')
    }

    await task.update({
      title: title,
      description: description,
      startTime: startTime,
      priority: priority,
    })

    res.redirect('/')
  }
  catch (error) {
    console.error(error)
    res.status(500).send('Ошибка обновления задачи')
  }
})

// Отметить задачу как выполненную / невыполненную
app.patch('/toggleTask/:id', checkAuth, async (req, res) => {
  try {
    const taskId = req.params.id
    const { completed } = req.body

    const task = await Tasks.findOne({
      where: {
        id: taskId,
        userId: req.userId,
      },
    })

    if (!task) {
      return res.status(404).json({ error: 'Задача не найдена' })
    }

    await task.update({ completed: completed })

    res.json({ message: 'Статус задачи обновлён', completed: task.completed })
  }
  catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Ошибка обновления статуса' })
  }
})

db.sync().then(() => {
  app.listen(3000, console.log('Сервер запущен по ссылке: http://localhost:3000'))
})
