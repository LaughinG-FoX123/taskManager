import { DataTypes, Sequelize } from 'sequelize'

const db = new Sequelize({
  dialect: 'sqlite',
  storage: './storage/storage.sqlite',
  // logging: false,
})

const Users = db.define('users', {
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  password: {
    type: DataTypes.STRING,
    allowNull: false,
  },
})

const Tasks = db.define('tasks', {
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  startTime: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  priority: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  completed: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: false,
  },
})

Users.hasMany(Tasks)
Tasks.belongsTo(Users)

export { Users, Tasks, db }
