import "./App.css";
import { useEffect, useState } from "react";
import {
  DragDropContext,
  Droppable,
  Draggable,
  type DropResult,
} from "@hello-pangea/dnd";
import { supabase } from "./supabase";

type TaskStatus = "todo" | "in_progress" | "in_review" | "done";

type Task = {
  id: string;
  title: string;
  status: TaskStatus;
  user_id: string;
};

const columns: { key: TaskStatus; label: string }[] = [
  { key: "todo", label: "To Do" },
  { key: "in_progress", label: "In Progress" },
  { key: "in_review", label: "In Review" },
  { key: "done", label: "Done" },
];

function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskTitle, setTaskTitle] = useState("");
  const [statusMessage, setStatusMessage] = useState("Loading board...");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    startApp();
  }, []);

  const startApp = async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        const { error } = await supabase.auth.signInAnonymously();

        if (error) {
          setStatusMessage("Could not start guest session.");
          setLoading(false);
          return;
        }
      }

      await loadTasks();
    } catch {
      setStatusMessage("Could not load the board.");
      setLoading(false);
    }
  };

  const loadTasks = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      setStatusMessage("Could not load the board.");
      setLoading(false);
      return;
    }

    setTasks((data as Task[]) || []);
    setStatusMessage("Board ready");
    setLoading(false);
  };

  const addTask = async () => {
    const cleanTitle = taskTitle.trim();
    if (!cleanTitle) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setStatusMessage("Could not identify the guest user.");
      return;
    }

    const { error } = await supabase.from("tasks").insert([
      {
        title: cleanTitle,
        status: "todo",
        priority: "normal",
        user_id: user.id,
      },
    ]);

    if (error) {
      setStatusMessage("Could not add task.");
      return;
    }

    setTaskTitle("");
    await loadTasks();
  };

  const deleteTask = async (id: string) => {
    const { error } = await supabase.from("tasks").delete().eq("id", id);

    if (error) {
      setStatusMessage("Could not delete task.");
      return;
    }

    await loadTasks();
  };

  const onDragEnd = async (result: DropResult) => {
    const { destination, source, draggableId } = result;

    if (!destination) return;

    const sourceStatus = source.droppableId as TaskStatus;
    const destinationStatus = destination.droppableId as TaskStatus;

    if (
      sourceStatus === destinationStatus &&
      source.index === destination.index
    ) {
      return;
    }

    const taskIndex = tasks.findIndex((task) => task.id === draggableId);
    if (taskIndex === -1) return;

    const updatedTasks = [...tasks];
    updatedTasks[taskIndex] = {
      ...updatedTasks[taskIndex],
      status: destinationStatus,
    };

    setTasks(updatedTasks);

    const { error } = await supabase
      .from("tasks")
      .update({ status: destinationStatus })
      .eq("id", draggableId);

    if (error) {
      setStatusMessage("Could not move task.");
      await loadTasks();
      return;
    }

    setStatusMessage("Board ready");
  };

  const getTasksByStatus = (status: TaskStatus) =>
    tasks.filter((task) => task.status === status);

  return (
    <div className="app">
      <header className="topbar">
        <h1>Task Board</h1>
        {statusMessage !== "Board ready" && <p>{statusMessage}</p>}
      </header>

      <section className="task-form">
        <input
          type="text"
          placeholder="Enter a task title"
          value={taskTitle}
          onChange={(e) => setTaskTitle(e.target.value)}
        />
        <button onClick={addTask}>Add Task</button>
      </section>

      {loading ? (
        <p className="status-message">Loading board...</p>
      ) : (
        <DragDropContext onDragEnd={onDragEnd}>
          <main className="board">
            {columns.map((column) => (
              <Droppable droppableId={column.key} key={column.key}>
                {(provided, snapshot) => (
                  <section
                    className={`column ${snapshot.isDraggingOver ? "drag-over" : ""}`}
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                  >
                    <h2>{column.label}</h2>

                    {getTasksByStatus(column.key).map((task, index) => (
                      <Draggable draggableId={task.id} index={index} key={task.id}>
                        {(providedDraggable, snapshotDraggable) => (
                          <div
                            className={`card ${snapshotDraggable.isDragging ? "dragging" : ""}`}
                            ref={providedDraggable.innerRef}
                            {...providedDraggable.draggableProps}
                            {...providedDraggable.dragHandleProps}
                          >
                            <h3>{task.title}</h3>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void deleteTask(task.id);
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </Draggable>
                    ))}

                    {provided.placeholder}
                  </section>
                )}
              </Droppable>
            ))}
          </main>
        </DragDropContext>
      )}
    </div>
  );
}

export default App;